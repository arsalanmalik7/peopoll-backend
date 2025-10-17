import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Hono } from 'hono';
import type { Handler } from 'hono/types';
import { console } from 'node:inspector';

const API_BASENAME = '/api';
const api = new Hono();

const __dirname = join(fileURLToPath(new URL('.', import.meta.url)), './app/api');

async function findRouteFiles(dir: string): Promise<string[]> {
  const files = await readdir(dir);
  let routes: string[] = [];
  for (const file of files) {
    const filePath = join(dir, file);
    const statResult = await stat(filePath);
    const posixFilePath = filePath.replace(/\\/g, '/');
    if (posixFilePath.includes('/__create/')) continue;
    if (statResult.isDirectory()) {
      routes = routes.concat(await findRouteFiles(filePath));
    } else if (file === 'route.js') {
      if (filePath === join(__dirname, 'route.js')) routes.unshift(filePath);
      else routes.push(filePath);
    }
  }
  return routes;
}

function getHonoPath(routeFile: string): { name: string; pattern: string }[] {
  const normalizedRouteFile = routeFile.replace(/\\/g, '/');
  const normalizedBaseDir = __dirname.replace(/\\/g, '/');
  const relativePath = normalizedRouteFile.replace(normalizedBaseDir, '');
  const parts = relativePath.split('/').filter(Boolean);
  const routeParts = parts.slice(0, -1);
  if (routeParts.length === 0) return [{ name: 'root', pattern: '' }];
  const transformedParts = routeParts.map((segment) => {
    const match = segment.match(/^(\[(\.\.\.)?([^\]]+)\])$/);
    if (match) {
      const dots = match[2];
      const param = match[3];
      return dots === '...'
        ? { name: param, pattern: `:${param}{.+}` }
        : { name: param, pattern: `:${param}` };
    }
    return { name: segment, pattern: segment };
  });
  return transformedParts;
}

async function registerRoutes() {
  const routeFiles = (await findRouteFiles(__dirname)).slice().sort((a, b) => b.length - a.length);
  api.routes = [];
  for (const routeFile of routeFiles) {
    const specifier = `${pathToFileURL(routeFile).href}?update=${Date.now()}`;
    const route = await import(/* @vite-ignore */ specifier);
    const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
    for (const method of methods) {
      if ((route as any)[method]) {
        const parts = getHonoPath(routeFile);
        const honoPath = `/${parts.map(({ pattern }) => pattern).join('/')}`;
        const handler: Handler = async (c) => {
          const params = c.req.param();
          return await (route as any)[method](c.req.raw, { params });
        };
        const methodLowercase = method.toLowerCase();
        switch (methodLowercase) {
          case 'get':
            api.get(honoPath, handler);
            break;
          case 'post':
            api.post(honoPath, handler);
            break;
          case 'put':
            api.put(honoPath, handler);
            break;
          case 'delete':
            api.delete(honoPath, handler);
            break;
          case 'patch':
            api.patch(honoPath, handler);
            break;
        }
      }
    }
  }
}

await registerRoutes();

export { api, API_BASENAME };


