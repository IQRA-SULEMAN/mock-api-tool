import path from "path";
import { defineConfig } from "prisma/config";

export default defineConfig({
  earlyAccess: true,
  schema: path.join("prisma", "schema.prisma"),
  datasource: {
    url: "postgresql://neondb_owner:npg_AOjz4ftVR8ry@ep-mute-snow-amu7fs0h-pooler.c-5.us-east-1.aws.neon.tech/neondb?sslmode=require",
  },
});