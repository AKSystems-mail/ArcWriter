// Demo mode flag — resolved ONCE at module load (see DEMO_SPEC.md).
// Entering /demo sets a session flag so in-app navigation + reloads stay in demo.
const here = typeof window !== 'undefined' && window.location.pathname.startsWith('/demo');
if (here) sessionStorage.setItem('aw_demo', '1');

export const IS_DEMO = here || sessionStorage.getItem('aw_demo') === '1';

export const DEMO_USER = {
    uid: 'demo-user',
    email: 'demo@arcwriter.us',
    displayName: 'Demo Writer',
    photoURL: null,
    getIdToken: async () => 'demo-token',
};

export const exitDemo = () => {
    sessionStorage.removeItem('aw_demo');
    window.location.assign('/');
};

// Hard navigation to /demo reseeds everything (in-memory store is built per page load).
export const resetDemo = () => window.location.assign('/demo');
