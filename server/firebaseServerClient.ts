import fs from 'node:fs';
import path from 'node:path';
import { getApp as getAdminApp, getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth, type Auth as AdminAuth } from 'firebase-admin/auth';
import {
  getApp as getClientApp,
  getApps as getClientApps,
  initializeApp as initializeClientApp,
  type FirebaseApp,
} from 'firebase/app';
import {
  getAuth as getClientAuth,
  signInWithEmailAndPassword,
  type Auth as ClientAuth,
  type User as ClientUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  limit as fsLimit,
  orderBy as fsOrderBy,
  query as fsQuery,
  runTransaction as fsRunTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where as fsWhere,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type FieldValue as ClientFieldValue,
  type Firestore as ClientFirestore,
  type OrderByDirection,
  type QueryConstraint,
  type Transaction,
  type WhereFilterOp,
} from 'firebase/firestore';

export interface AppletFirebaseConfig {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const SERVER_CLIENT_APP_NAME = 'growy-payment-server';
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

let cachedAppletConfig: AppletFirebaseConfig | null = null;
let cachedClientApp: FirebaseApp | null = null;
let cachedClientAuth: ClientAuth | null = null;
let cachedClientDb: ClientFirestore | null = null;
let cachedAdminAuth: AdminAuth | null = null;
let cachedTokenExpiresAtMs = 0;
let inFlightSignIn: Promise<ClientUser> | null = null;

export class ServerFirebaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServerFirebaseConfigError';
  }
}

export function readAppletFirebaseConfig(): AppletFirebaseConfig {
  if (cachedAppletConfig) return cachedAppletConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as AppletFirebaseConfig;
      cachedAppletConfig = parsed;
      return parsed;
    }
  } catch {
    // Fallback abajo
  }
  cachedAppletConfig = {};
  return cachedAppletConfig;
}

export function isServerSessionError(err: unknown): boolean {
  if (err instanceof ServerFirebaseConfigError) return true;
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code.startsWith('auth/') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('UNAUTHENTICATED') ||
    msg.includes('Could not load the default credentials') ||
    msg.includes('FIREBASE_SERVER_EMAIL') ||
    msg.includes('FIREBASE_SERVER_PASSWORD')
  );
}

/**
 * Inicializa firebase-admin únicamente con projectId (sin credenciales ni IAM)
 * exclusivamente para verificar ID tokens de clientes con verifyIdToken(token).
 */
export function getTokenVerifierAuth(): AdminAuth {
  if (cachedAdminAuth) return cachedAdminAuth;
  const cfg = readAppletFirebaseConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || cfg.projectId;
  if (!projectId) {
    throw new ServerFirebaseConfigError(
      'Falta projectId en firebase-applet-config.json para verificar tokens de clientes.'
    );
  }
  const verifierName = 'growy-token-verifier';
  const existing = getAdminApps().find((a) => a.name === verifierName);
  const app = existing ?? initializeAdminApp({ projectId }, verifierName);
  cachedAdminAuth = getAdminAuth(app);
  return cachedAdminAuth;
}

function getOrInitClientSdk(): { app: FirebaseApp; auth: ClientAuth; db: ClientFirestore } {
  if (cachedClientApp && cachedClientAuth && cachedClientDb) {
    return { app: cachedClientApp, auth: cachedClientAuth, db: cachedClientDb };
  }

  const cfg = readAppletFirebaseConfig();
  const apiKey = cfg.apiKey?.trim();
  const authDomain = cfg.authDomain?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || cfg.projectId?.trim();
  const appId = cfg.appId?.trim();
  const databaseId =
    process.env.FIRESTORE_DATABASE_ID?.trim() || cfg.firestoreDatabaseId?.trim();

  if (!apiKey || !projectId || !appId || !databaseId) {
    throw new ServerFirebaseConfigError(
      'Configuración incompleta en firebase-applet-config.json para iniciar la sesión del servidor.'
    );
  }

  const existingApp = getClientApps().find((a) => a.name === SERVER_CLIENT_APP_NAME);
  const app =
    existingApp ??
    initializeClientApp(
      {
        apiKey,
        authDomain,
        projectId,
        appId,
        storageBucket: cfg.storageBucket,
        messagingSenderId: cfg.messagingSenderId,
      },
      SERVER_CLIENT_APP_NAME
    );

  const auth = getClientAuth(app);
  // Crítico: siempre usar firestoreDatabaseId de firebase-applet-config.json, nunca (default)
  const db = databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);

  cachedClientApp = app;
  cachedClientAuth = auth;
  cachedClientDb = db;
  return { app, auth, db };
}

function readServerCredentials(): { email: string; password: string } {
  const email = (process.env.FIREBASE_SERVER_EMAIL || '').trim();
  const password = process.env.FIREBASE_SERVER_PASSWORD || '';
  if (!email || !password) {
    throw new ServerFirebaseConfigError(
      'La sesión técnica del servidor no está configurada (faltan credenciales en el entorno).'
    );
  }
  return { email, password };
}

function parseJwtExpMs(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 0;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      exp?: number;
    };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

/**
 * Inicia o renueva automáticamente la sesión del usuario técnico en Firebase Auth
 * usando FIREBASE_SERVER_EMAIL y FIREBASE_SERVER_PASSWORD sin exponerlas en logs.
 */
async function ensureAuthenticatedServerUser(forceRefresh = false): Promise<ClientUser> {
  const { auth } = getOrInitClientSdk();
  const currentUser = auth.currentUser;

  if (currentUser && !forceRefresh) {
    const now = Date.now();
    if (cachedTokenExpiresAtMs > now + TOKEN_REFRESH_MARGIN_MS) {
      return currentUser;
    }
    try {
      const renewedToken = await currentUser.getIdToken(false);
      cachedTokenExpiresAtMs = parseJwtExpMs(renewedToken) || now + 45 * 60 * 1000;
      return currentUser;
    } catch {
      // Continuar con renovación forzada o re-login
    }
  }

  if (currentUser && forceRefresh) {
    try {
      const renewedToken = await currentUser.getIdToken(true);
      cachedTokenExpiresAtMs = parseJwtExpMs(renewedToken) || Date.now() + 45 * 60 * 1000;
      return currentUser;
    } catch {
      // Si falló refresh, re-autenticar con correo y contraseña
    }
  }

  if (inFlightSignIn) {
    return inFlightSignIn;
  }

  const { email, password } = readServerCredentials();
  inFlightSignIn = (async () => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const idToken = await cred.user.getIdToken(false);
      cachedTokenExpiresAtMs = parseJwtExpMs(idToken) || Date.now() + 45 * 60 * 1000;
      return cred.user;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      // Nunca logueamos email, contraseña ni el objeto de error completo que pueda contener credenciales
      console.error('[ServerFirebase] No se pudo autenticar la sesión técnica del servidor:', code || 'error');
      throw new ServerFirebaseConfigError(
        'No se pudo iniciar la sesión técnica del servidor en Firebase.'
      );
    } finally {
      inFlightSignIn = null;
    }
  })();

  return inFlightSignIn;
}

/**
 * Sentinels equivalentes a Admin SDK FieldValue, pero usando el SDK cliente de Firebase.
 */
export const ServerFieldValue = {
  serverTimestamp: (): ClientFieldValue => serverTimestamp(),
  increment: (n: number): ClientFieldValue => increment(n),
  delete: (): ClientFieldValue => deleteField(),
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Elimina claves con valor `undefined` (no permitidas por el SDK cliente de Firestore)
 * preservando sentinels de FieldValue, Date, arrays y objetos anidados.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    out[k] = stripUndefinedDeep(v);
  }
  return out as T;
}

function isAuthExpiredError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  return code === 'unauthenticated';
}

async function withServerSession<T>(op: (db: ClientFirestore) => Promise<T>): Promise<T> {
  await ensureAuthenticatedServerUser(false);
  const { db } = getOrInitClientSdk();
  try {
    return await op(db);
  } catch (err) {
    if (isAuthExpiredError(err)) {
      await ensureAuthenticatedServerUser(true);
      return op(db);
    }
    throw err;
  }
}

export interface ServerDocSnapshot<T = DocumentData> {
  exists: boolean;
  id: string;
  data: () => T | undefined;
}

export interface ServerDocRef {
  readonly id: string;
  readonly path: string;
  readonly _ref: DocumentReference<DocumentData>;
  get: () => Promise<ServerDocSnapshot>;
  set: (data: Record<string, unknown>, options?: { merge?: boolean }) => Promise<void>;
  update: (data: Record<string, unknown>) => Promise<void>;
  collection: (subCollectionPath: string) => ServerCollectionRef;
}

export interface ServerQuerySnapshot {
  readonly empty: boolean;
  readonly size: number;
  readonly docs: Array<ServerDocSnapshot>;
}

export interface ServerQueryRef {
  where: (field: string, op: WhereFilterOp, value: unknown) => ServerQueryRef;
  orderBy: (field: string, direction?: OrderByDirection) => ServerQueryRef;
  limit: (count: number) => ServerQueryRef;
  get: () => Promise<ServerQuerySnapshot>;
}

export interface ServerCollectionRef extends ServerQueryRef {
  doc: (id?: string) => ServerDocRef;
  add: (data: Record<string, unknown>) => Promise<ServerDocRef>;
}

export interface ServerTransaction {
  get: (ref: ServerDocRef) => Promise<ServerDocSnapshot>;
  set: (ref: ServerDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) => void;
  update: (ref: ServerDocRef, data: Record<string, unknown>) => void;
}

export interface ServerFirestoreDb {
  collection: (collectionPath: string) => ServerCollectionRef;
  runTransaction: <T>(updateFn: (tx: ServerTransaction) => Promise<T>) => Promise<T>;
}

function wrapDocSnapshot(snap: DocumentSnapshot<DocumentData>): ServerDocSnapshot {
  return {
    exists: snap.exists(),
    id: snap.id,
    data: () => snap.data(),
  };
}

function wrapDocRef(db: ClientFirestore, rawRef: DocumentReference<DocumentData>): ServerDocRef {
  return {
    id: rawRef.id,
    path: rawRef.path,
    _ref: rawRef,
    get: async () => {
      const snap = await withServerSession(() => getDoc(rawRef));
      return wrapDocSnapshot(snap);
    },
    set: async (data, options) => {
      const clean = stripUndefinedDeep(data);
      await withServerSession(() =>
        options?.merge ? setDoc(rawRef, clean, { merge: true }) : setDoc(rawRef, clean)
      );
    },
    update: async (data) => {
      const clean = stripUndefinedDeep(data);
      await withServerSession(() => updateDoc(rawRef, clean));
    },
    collection: (subPath: string) => wrapCollectionRef(db, `${rawRef.path}/${subPath}`),
  };
}

function wrapQueryRef(
  db: ClientFirestore,
  collectionPath: string,
  constraints: QueryConstraint[]
): ServerQueryRef {
  return {
    where: (field, op, value) =>
      wrapQueryRef(db, collectionPath, [...constraints, fsWhere(field, op, value)]),
    orderBy: (field, direction) =>
      wrapQueryRef(db, collectionPath, [...constraints, fsOrderBy(field, direction)]),
    limit: (count) => wrapQueryRef(db, collectionPath, [...constraints, fsLimit(count)]),
    get: async () => {
      const snap = await withServerSession(() => {
        const q = fsQuery(collection(db, collectionPath), ...constraints);
        return getDocs(q);
      });
      const docs = snap.docs.map((d) => wrapDocSnapshot(d));
      return {
        empty: snap.empty,
        size: snap.size,
        docs,
      };
    },
  };
}

function wrapCollectionRef(db: ClientFirestore, collectionPath: string): ServerCollectionRef {
  const baseQuery = wrapQueryRef(db, collectionPath, []);
  return {
    ...baseQuery,
    doc: (id?: string) => {
      const rawRef = id ? doc(db, collectionPath, id) : doc(collection(db, collectionPath));
      return wrapDocRef(db, rawRef);
    },
    add: async (data: Record<string, unknown>) => {
      const clean = stripUndefinedDeep(data);
      const rawRef = await withServerSession(() => addDoc(collection(db, collectionPath), clean));
      return wrapDocRef(db, rawRef);
    },
  };
}

function wrapTransaction(tx: Transaction): ServerTransaction {
  return {
    get: async (ref) => {
      const snap = await tx.get(ref._ref);
      return wrapDocSnapshot(snap);
    },
    set: (ref, data, options) => {
      const clean = stripUndefinedDeep(data);
      if (options?.merge) {
        tx.set(ref._ref, clean, { merge: true });
      } else {
        tx.set(ref._ref, clean);
      }
    },
    update: (ref, data) => {
      const clean = stripUndefinedDeep(data);
      tx.update(ref._ref, clean);
    },
  };
}

function buildAdapter(db: ClientFirestore): ServerFirestoreDb {
  return {
    collection: (collectionPath: string) => wrapCollectionRef(db, collectionPath),
    runTransaction: async <T>(updateFn: (tx: ServerTransaction) => Promise<T>): Promise<T> => {
      return withServerSession(() =>
        fsRunTransaction(db, async (tx) => updateFn(wrapTransaction(tx)))
      );
    },
  };
}

let cachedAdapter: ServerFirestoreDb | null = null;

/**
 * Garantiza que la sesión técnica del servidor esté autenticada en Firebase Auth
 * y devuelve el cliente Firestore (SDK cliente) apuntando al firestoreDatabaseId correcto.
 * Lanza ServerFirebaseConfigError si faltan FIREBASE_SERVER_EMAIL / FIREBASE_SERVER_PASSWORD.
 */
export async function ensureServerPaymentFirestore(): Promise<{
  db: ServerFirestoreDb;
  uid: string;
}> {
  const user = await ensureAuthenticatedServerUser(false);
  const { db } = getOrInitClientSdk();
  if (!cachedAdapter) {
    cachedAdapter = buildAdapter(db);
  }
  return { db: cachedAdapter, uid: user.uid };
}

/**
 * Indica de forma segura (sin exponer valores) si el servidor tiene configuradas
 * las variables de la sesión técnica.
 */
export function hasServerFirebaseCredentials(): boolean {
  return Boolean(
    (process.env.FIREBASE_SERVER_EMAIL || '').trim() &&
      (process.env.FIREBASE_SERVER_PASSWORD || '')
  );
}
