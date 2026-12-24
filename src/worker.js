import { DurableObject } from 'cloudflare:workers';
export class TableRoom extends DurableObject {}
export default { fetch() { return new Response('Not found', { status: 404 }); } };
