// Fixtures for the in-memory demo — built from snapshot.json (generated daily, never hand-edit).
import snapshot from './snapshot.json';

export const SNAPSHOT = snapshot;
export const DEMO_UID = 'demo-user';
const UNIVERSE_ID = 'universe_395edc76';
export const PROJECT_ID = snapshot.project.id || 'project_1dba5371';
export const PROJECT_PATH = `universes/${UNIVERSE_ID}/projects/${PROJECT_ID}`;
export const DEMO_ME = {
    displayName: 'Demo Writer',
    email: 'demo@arcwriter.us',
    subscription_status: 'active',
    plan: 'STUDIO_PASS',
    studio_credits: 9999,
};

const toTimestamp = (iso) => ({ seconds: Math.floor((Date.parse(iso) || Date.now()) / 1000) });

export function buildStore() {
    const store = new Map();
    store.set(`users/${DEMO_UID}`, { ...DEMO_ME });
    store.set(PROJECT_PATH, {
        ...snapshot.project,
        owner_id: DEMO_UID,
        status: 'active',
        created_at: toTimestamp(snapshot.project.created_at),
    });
    store.set(`${PROJECT_PATH}/script/content`, { blocks: snapshot.blocks });
    return store;
}

export const projectForApi = () => ({
    id: PROJECT_ID,
    ...SNAPSHOT.project,
    owner_id: DEMO_UID,
    status: 'active',
});
