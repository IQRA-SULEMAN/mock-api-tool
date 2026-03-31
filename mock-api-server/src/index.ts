import express, { Request, Response } from 'express';
import { Pool } from 'pg';
import * as dotenv from 'dotenv';
import { match } from 'path-to-regexp';
import cors from 'cors';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const app = express();
const PORT = 3000;

app.use(cors({
  origin: '*',
}));

app.use(express.json());

// -------------------------------------------------------------------
// CREATE TABLE on startup
// -------------------------------------------------------------------
async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mocks (
      id SERIAL PRIMARY KEY,
      path TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'GET',
      status_code INTEGER NOT NULL DEFAULT 200,
      response_body JSONB NOT NULL DEFAULT '{}',
      headers JSONB NOT NULL DEFAULT '{}',
      delay INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  console.log('✓ Database table ready');
}

async function seedTestMock() {
  const result = await pool.query(
    `SELECT id FROM mocks WHERE path = $1 AND method = $2`,
    ['/test', 'GET']
  );

  if (result.rows.length === 0) {
    await pool.query(
      `INSERT INTO mocks (path, method, status_code, response_body)
       VALUES ($1, $2, $3, $4)`,
      ['/test', 'GET', 200, JSON.stringify({ hello: 'world' })]
    );
    console.log('✓ Test mock inserted into database');
  } else {
    console.log('✓ Test mock already exists in database');
  }
}

// -------------------------------------------------------------------
// MANAGEMENT API ROUTES
// -------------------------------------------------------------------
// Welcome route — shown when someone visits the root URL
app.get('/', (req: Request, res: Response) => {
  res.json({
    name: '🧪 Mock API Server',
    status: 'running',
    version: '1.0.0',
    description: 'A developer tool for creating fake API endpoints',
    links: {
      dashboard: 'https://mock-api-tool.vercel.app',
      all_mocks: '/api/mocks',
      docs: 'https://github.com/IQRA-SULEMAN/mock-api-tool',
    },
    usage: {
      list_mocks: 'GET /api/mocks',
      create_mock: 'POST /api/mocks',
      delete_mock: 'DELETE /api/mocks/:id',
    },
    example: 'Try GET /test → returns { hello: world }',
  });
});

// GET /api/mocks — list all mocks
app.get('/api/mocks', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT * FROM mocks ORDER BY created_at DESC`
    );
    res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error fetching mocks:', error);
    res.status(500).json({ error: 'Failed to fetch mocks' });
  }
});

// POST /api/mocks — create a new mock
app.post('/api/mocks', async (req: Request, res: Response) => {
  const {
    path,
    method = 'GET',
    statusCode = 200,
    responseBody = {},
    headers = {},
    delay = 0,
  } = req.body;

  if (!path) {
    res.status(400).json({
      error: 'Validation failed',
      message: 'The "path" field is required. Example: "/users"',
    });
    return;
  }

  if (!path.startsWith('/')) {
    res.status(400).json({
      error: 'Validation failed',
      message: 'The "path" must start with /. Example: "/users"',
    });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO mocks (path, method, status_code, response_body, headers, delay)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        path,
        method.toUpperCase(),
        statusCode,
        JSON.stringify(responseBody),
        JSON.stringify(headers),
        delay,
      ]
    );

    console.log(`✓ New mock created: [${method.toUpperCase()}] ${path}`);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating mock:', error);
    res.status(500).json({ error: 'Failed to create mock' });
  }
});

// DELETE /api/mocks/:id — delete a mock by ID
app.delete('/api/mocks/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `DELETE FROM mocks WHERE id = $1 RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        error: 'Not found',
        message: `No mock found with id ${id}`,
      });
      return;
    }

    console.log(`✓ Mock deleted: id ${id}`);
    res.status(200).json({
      message: `Mock ${id} deleted successfully`,
      deleted: result.rows[0],
    });
  } catch (error) {
    console.error('Error deleting mock:', error);
    res.status(500).json({ error: 'Failed to delete mock' });
  }
});

// -------------------------------------------------------------------
// CATCH-ALL ROUTE — now with dynamic path matching!
//
// How dynamic matching works:
// 1. We fetch ALL mocks from the database
// 2. For each mock, we use path-to-regexp to check if the incoming
//    URL matches the mock's pattern
// 3. For example, mock path "/users/:id" will match "/users/123"
// 4. We return the first match we find
// -------------------------------------------------------------------
app.all('/{*path}', async (req: Request, res: Response) => {
  const incomingMethod = req.method.toUpperCase();
  const incomingPath = req.path;

  console.log(`→ Incoming request: [${incomingMethod}] ${incomingPath}`);

  try {
    // Fetch all mocks that match the HTTP method
    const result = await pool.query(
      `SELECT * FROM mocks WHERE method = $1`,
      [incomingMethod]
    );

    // Loop through each mock and check if its path pattern
    // matches the incoming URL
    let matchedMock = null;

    for (const mock of result.rows) {
      // match() from path-to-regexp returns a function
      // that tests whether a URL matches a pattern
      const matchFn = match(mock.path, { decode: decodeURIComponent });
      const matched = matchFn(incomingPath);

      if (matched) {
        matchedMock = mock;
        // Log any dynamic params that were captured
        // e.g. for /users/:id matching /users/123, params = { id: '123' }
        console.log(`✓ Match found! Pattern: ${mock.path}, Params:`, matched.params);
        break;
      }
    }

    if (matchedMock) {
      // Handle delay
      if (matchedMock.delay && matchedMock.delay > 0) {
        console.log(`⏱ Waiting ${matchedMock.delay}ms before responding...`);
        await new Promise((resolve) => setTimeout(resolve, matchedMock.delay));
      }

      // Apply custom headers
      const headers = matchedMock.headers as Record<string, string>;
      Object.entries(headers).forEach(([key, value]) => {
        res.setHeader(key, value);
      });

      res.status(matchedMock.status_code).json(matchedMock.response_body);
    } else {
      console.log(`✗ No mock found for [${incomingMethod}] ${incomingPath}`);
      res.status(404).json({
        error: 'No mock found',
        message: `No mock is defined for [${incomingMethod}] ${incomingPath}`,
        hint: 'Use POST /api/mocks to create one',
      });
    }
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Something went wrong querying the database',
    });
  }
});

// -------------------------------------------------------------------
// START SERVER
// -------------------------------------------------------------------
async function main() {
  await initDatabase();
  await seedTestMock();

  app.listen(PORT, () => {
    console.log(`
🚀 Mock API Server is running!
   Local URL: http://localhost:${PORT}

   Management API:
   GET    http://localhost:${PORT}/api/mocks
   POST   http://localhost:${PORT}/api/mocks
   DELETE http://localhost:${PORT}/api/mocks/:id
    `);
  });
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});