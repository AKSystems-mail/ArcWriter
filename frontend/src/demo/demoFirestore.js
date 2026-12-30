// In-memory stand-in for firebase/firestore — only the surface the app calls.
// No network, no persistence: edits vanish on reload.
import { buildStore, PROJECT_PATH } from './fixtures';

let store = null;
const listeners = new Set();
const ensure = () => (store ||= buildStore());
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Any universes/*/projects/* path resolves to the one demo project.
const canon = (segments) => segments.join('/').replace(/^universes\/[^/]+\/projects\/[^/]+/, PROJECT_PATH);

function docRef(path) {
    const parts = path.split('/');
    const n = parts.length;
    return {
        __doc: true,
        id: parts[n - 1],
        path,
        // Firestore shape: doc.ref.parent = collection, .parent.parent = parent doc.
        parent: { id: parts[n - 2], parent: n >= 4 ? { id: parts[n - 3], parent: null } : null },
    };
}

export const doc = (_db, ...segments) => docRef(canon(segments));

export const collection = (_db, name) => ({ __collection: name });
export const collectionGroup = (_db, name) => ({ __group: name });
export const query = (base, ...constraints) => ({ ...base, constraints });
export const where = (field, op, value) => ({ c: 'where', field, op, value });
export const orderBy = (field, dir = 'asc') => ({ c: 'order', field, dir });
export const limit = (n) => ({ c: 'limit', n });

const docSnap = (ref, exists) => ({
    id: ref.id,
    ref,
    exists: () => exists,
    data: () => (exists ? clone(ensure().get(ref.path)) : undefined),
});

const pathMatches = (path, target) => {
    if (target.__group) return new RegExp(`(^|/)${target.__group}/[^/]+$`).test(path);
    if (target.__collection) return new RegExp(`^${target.__collection}/[^/]+$`).test(path);
    return false;
};

function runQuery(target) {
    const constraints = target.constraints || [];
    const where = constraints.find((c) => c.c === 'where');
    const order = constraints.find((c) => c.c === 'order');
    const lim = constraints.find((c) => c.c === 'limit');
    let refs = [];
    for (const path of ensure().keys()) {
        if (!pathMatches(path, target)) continue;
        const data = ensure().get(path);
        if (where && data) {
            const v = data[where.field];
            if (where.op === '==' && v !== where.value) continue;
        }
        refs.push(docRef(path));
    }
    if (order) {
        refs.sort((a, b) => {
            const av = ensure().get(a.path)?.[order.field] ?? 0;
            const bv = ensure().get(b.path)?.[order.field] ?? 0;
            return (av < bv ? -1 : av > bv ? 1 : 0) * (order.dir === 'desc' ? -1 : 1);
        });
    }
    if (lim) refs = refs.slice(0, lim.n);
    return refs;
}

const querySnap = (target) => {
    const docs = runQuery(target).map((ref) => docSnap(ref, true));
    return { empty: docs.length === 0, docs, size: docs.length, forEach: (cb) => docs.forEach(cb) };
};

export async function getDocs(target) {
    return querySnap(target);
}

export async function getDoc(ref) {
    if (ref.__doc) return docSnap(ref, ensure().has(ref.path));
    return querySnap(ref);
}

export function onSnapshot(target, onNext, onError) {
    const emit = () => {
        try {
            onNext(target.__doc ? docSnap(target, ensure().has(target.path)) : querySnap(target));
        } catch (e) {
            if (onError) onError(e);
            else console.error(e);
        }
    };
    const l = { target, emit };
    listeners.add(l);
    emit();
    return () => listeners.delete(l);
}

const notify = (path) => {
    listeners.forEach((l) => {
        if (l.target.__doc ? l.target.path === path : pathMatches(path, l.target)) l.emit();
    });
};

export async function setDoc(ref, data, opts) {
    const cur = opts?.merge ? clone(ensure().get(ref.path) || {}) : {};
    ensure().set(ref.path, { ...cur, ...clone(data) });
    notify(ref.path);
}

const setPath = (obj, dotted, value) => {
    const keys = dotted.split('.');
    let cur = obj;
    for (const k of keys.slice(0, -1)) cur = cur[k] = cur[k] || {};
    cur[keys[keys.length - 1]] = value;
};

export async function updateDoc(ref, fields) {
    const cur = clone(ensure().get(ref.path) || {});
    Object.entries(fields).forEach(([k, v]) => {
        if (k.includes('.')) setPath(cur, k, clone(v));
        else cur[k] = clone(v);
    });
    ensure().set(ref.path, cur);
    notify(ref.path);
}

export async function deleteDoc(ref) {
    ensure().delete(ref.path);
    notify(ref.path);
}
