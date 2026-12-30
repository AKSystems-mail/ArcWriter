// Guided tour for /demo — copy per DEMO_SPEC.md §Tour.
export const UNIVERSE_ID = 'universe_395edc76';
export const PROJECT_ID = 'project_1dba5371';

const BEAT_SHEET = `/project/${PROJECT_ID}/beat-sheet`;
const EDITOR = `/project/${PROJECT_ID}/editor`;

export const TOUR_STEPS = [
    {
        route: '/demo',
        target: '[data-demo="project-card"]',
        title: '01 — Your studio dashboard',
        body: 'Every project in one place. This demo is a real, working screenplay: "The Art of Being Invisible".',
    },
    {
        route: BEAT_SHEET,
        target: '[data-demo="beat-sheet"]',
        title: '02 — Story architecture',
        body: 'The beat sheet breaks the story into the fifteen story beats — each one editable.',
    },
    {
        route: EDITOR,
        target: '[data-demo="editor"]',
        title: '03 — The screenplay editor',
        body: 'Industry-standard formatting as you type: sluglines, action, character, dialogue, parentheticals.',
    },
    {
        route: EDITOR,
        target: '[data-demo="insights"]',
        title: '04 — Story Insights',
        body: 'Scene dynamics and logic scores, computed from the script. In the demo these show the last saved analysis.',
    },
    {
        route: BEAT_SHEET,
        target: '[data-demo="characters"]',
        title: '05 — Character dossiers',
        body: 'Cast, roles and visual anchors — kept in sync with the script.',
    },
    {
        route: '/pitchdeck',
        target: '[data-demo="pitch-gallery"]',
        title: '06 — Pitch deck',
        body: 'Poster, tagline and pitch materials, ready to present.',
    },
    {
        route: BEAT_SHEET,
        target: '[data-demo="pitch-tracker"]',
        title: '07 — Share links & analytics',
        body: 'Send a pitch link to a reader and see who opened it and how far they read.',
    },
    {
        route: '/demo',
        target: null,
        title: '08 — Try it yourself',
        body: 'Edit anything you like. Nothing here is saved — this copy resets every time you reload. Ready for your own project?',
    },
];
