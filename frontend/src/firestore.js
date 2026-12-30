// Firestore facade: real SDK in production, in-memory shim under /demo.
// Every page must import Firestore functions from here (see DEMO_SPEC.md §4).
import * as real from 'firebase/firestore';
import * as shim from './demo/demoFirestore';
import { IS_DEMO } from './demo/demo';

const impl = IS_DEMO ? shim : real;

export const collection = impl.collection;
export const collectionGroup = impl.collectionGroup;
export const deleteDoc = impl.deleteDoc;
export const doc = impl.doc;
export const getDoc = impl.getDoc;
export const getDocs = impl.getDocs;
export const limit = impl.limit;
export const onSnapshot = impl.onSnapshot;
export const orderBy = impl.orderBy;
export const query = impl.query;
export const setDoc = impl.setDoc;
export const updateDoc = impl.updateDoc;
export const where = impl.where;
