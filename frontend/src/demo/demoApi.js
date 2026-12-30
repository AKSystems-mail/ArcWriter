// Intercepts same-origin /api/* in demo mode and answers from snapshot.json.
// Nothing reaches Cloud Run. Unknown routes -> 200 {}.
import { SNAPSHOT, DEMO_ME, projectForApi } from './fixtures';

const insights = SNAPSHOT.project.insights || {};
const shares = SNAPSHOT.shares || [];
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const analyticsFor = (hash) => {
    const share = shares.find((s) => s.hash === hash);
    const stats = { total_views: 0, teaser_plays: 0, script_opens: 0, max_scroll: 0, avg_time_seconds: 0, locations: [], timeline: [] };
    const ips = new Set();
    for (const e of share?.events || []) {
        if (e.type === 'view') stats.total_views += 1;
        if (e.type === 'play_teaser') stats.teaser_plays += 1;
        if (e.type === 'read_script') stats.script_opens += 1;
        if (e.type === 'scroll_depth') stats.max_scroll = Math.max(stats.max_scroll, e.metadata?.depth || 0);
        if (e.ip) ips.add(e.ip);
    }
    stats.locations = [...ips].slice(0, 12);
    return stats;
};

const json = (body, status = 200) =>
    new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });

// [method, pattern, handler(match, body)]
const ROUTES = [
    ['POST', /^\/api\/critique$/, () => ({ ...(insights.scene_dynamics || {}), score: insights.logic_score })],
    ['POST', /^\/api\/script\/hook_scan$/, () => insights.hook_scan_result || null],
    ['POST', /^\/api\/script\/macro_audit$/, () => insights.macro_audit_result || null],
    ['POST', /^\/api\/script\/generate_starter$/, () => ({ blocks: SNAPSHOT.blocks })],
    ['POST', /^\/api\/script\/suggest_dialogue$/, () => []],
    ['POST', /^\/api\/script\/generate_scene$/, () => ({ blocks: [] })],
    ['GET', /^\/api\/script\/list_snapshots\/[^/]+\/[^/]+$/, () => SNAPSHOT.snapshots],
    ['POST', /^\/api\/script\/save_snapshot$/, () => ({ status: 'success', snapshot_id: 'demo' })],
    ['POST', /^\/api\/script\/restore_snapshot$/, () => ({ status: 'success' })],
    ['POST', /^\/api\/bible\/update$/, () => ({ status: 'success', message: 'Updated (demo — not saved).' })],
    ['POST', /^\/api\/project\/character\/update_anchor$/, () => ({ status: 'success' })],
    ['POST', /^\/api\/assets\/.+$/, () => ({ status: 'disabled' })],
    ['GET', /^\/api\/user\/me$/, () => DEMO_ME],
    ['GET', /^\/api\/share\/list-all$/, () => shares],
    ['GET', /^\/api\/share\/list\/[^/]+\/[^/]+$/, () => shares],
    ['GET', /^\/api\/share\/analytics\/([^/]+)$/, (m) => analyticsFor(m[1])],
    ['POST', /^\/api\/share\/revoke\/[^/]+$/, () => ({ status: 'revoked' })],
    ['POST', /^\/api\/share\/create$/, () => ({ hash: 'demo', share_url: '#', status: 'demo' })],
    ['GET', /^\/api\/project\/[^/]+\/[^/]+$/, () => projectForApi()],
    ['GET', /^\/api\/manual\/section\/[^/]+$/, () => ({
        slugline: 'INT. ARCWRITER MANUAL - CONTINUOUS',
        character: 'SYSTEM',
        dialogue: 'The full studio manual is available inside your ArcWriter account.',
    })],
];

const SLOW = new Set(['/api/critique', '/api/script/hook_scan', '/api/script/macro_audit']);

export function installDemoApi() {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
        const raw = typeof input === 'string' ? input : input?.url || '';
        const url = raw.startsWith(window.location.origin) ? raw.slice(window.location.origin.length) : raw;
        if (!url.startsWith('/api/')) return realFetch(input, init);

        const method = (init?.method || 'GET').toUpperCase();
        const path = url.split('?')[0];
        const route = ROUTES.find(([m, re]) => m === method && re.test(path));
        if (SLOW.has(path)) await delay(1200);
        if (!route) {
            if (path !== '/api/client_error') console.info('[demo] unhandled API call', method, path);
            return json({});
        }
        try {
            const body = init?.body ? JSON.parse(init.body) : undefined;
            return json(route[2](path.match(route[1]), body));
        } catch (e) {
            console.error('[demo] API handler failed', path, e);
            return json({}, 500);
        }
    };
}
