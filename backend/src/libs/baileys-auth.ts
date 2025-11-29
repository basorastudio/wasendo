import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
  WASocket,
  AuthenticationState
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import path from "path";
import fs from "fs";
import { logger } from "../utils/logger";

interface BaileysAuthStateResult {
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}

/**
 * Get or create authentication state for a WhatsApp session
 * @param sessionId - Unique session identifier (e.g., whatsapp.id)
 * @returns Authentication state and save function
 */
export const getAuthState = async (
  sessionId: string
): Promise<BaileysAuthStateResult> => {
  const authPath = path.resolve(
    __dirname,
    "..",
    "..",
    ".baileys_auth",
    `session_${sessionId}`
  );

  // Create auth directory if it doesn't exist
  if (!fs.existsSync(authPath)) {
    fs.mkdirSync(authPath, { recursive: true });
    logger.info(`Created auth directory for session ${sessionId}`);
  }

  try {
    const { state, saveCreds } = await useMultiFileAuthState(authPath);
    logger.info(`Loaded auth state for session ${sessionId}`);
    return { state, saveCreds };
  } catch (error) {
    logger.error(`Error loading auth state for session ${sessionId}: ${error}`);
    throw error;
  }
};

/**
 * Delete authentication state for a WhatsApp session
 * @param sessionId - Unique session identifier
 */
export const deleteAuthState = async (sessionId: string): Promise<void> => {
  const authPath = path.resolve(
    __dirname,
    "..",
    "..",
    ".baileys_auth",
    `session_${sessionId}`
  );

  try {
    if (fs.existsSync(authPath)) {
      fs.rmSync(authPath, { recursive: true, force: true });
      logger.info(`Deleted auth state for session ${sessionId}`);
    }
  } catch (error) {
    logger.error(`Error deleting auth state for session ${sessionId}: ${error}`);
    throw error;
  }
};

/**
 * Check if session has existing authentication
 * @param sessionId - Unique session identifier
 * @returns boolean indicating if auth exists
 */
export const hasAuthState = (sessionId: string): boolean => {
  const authPath = path.resolve(
    __dirname,
    "..",
    "..",
    ".baileys_auth",
    `session_${sessionId}`
  );
  
  const credsPath = path.join(authPath, "creds.json");
  return fs.existsSync(credsPath);
};
