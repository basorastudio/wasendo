import { WASocket } from "@whiskeysockets/baileys";
import Whatsapp from "../../models/Whatsapp";
import { logger } from "../../utils/logger";

interface Session extends WASocket {
  id?: number;
}

const wbotMonitor = async (
  wbot: Session,
  whatsapp: Whatsapp
): Promise<void> => {
  try {
    // Connection monitoring is now handled primarily in libs/wbot.ts
    // This file is kept for compatibility and potential future extensions

    wbot.ev.on("connection.update", (update) => {
      const { connection } = update;
      if (connection) {
        logger.info(`Monitor: Connection status for ${whatsapp.name}: ${connection}`);
      }
    });

  } catch (err) {
    logger.error(`Error in wbotMonitor: ${err}`);
  }
};

export default wbotMonitor;
