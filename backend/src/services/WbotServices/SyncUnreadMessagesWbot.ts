import { WASocket } from "@whiskeysockets/baileys";
import Queue from "../../libs/Queue";
import { logger } from "../../utils/logger";
import VerifyStepsChatFlowTicket from "../ChatFlowServices/VerifyStepsChatFlowTicket";
import FindOrCreateTicketService from "../TicketServices/FindOrCreateTicketService";
import VerifyContact from "./helpers/VerifyContact";
import VerifyMediaMessage from "./helpers/VerifyMediaMessage";
import VerifyMessage from "./helpers/VerifyMessage";
import { getChats, getMessages } from "../../libs/baileys-store";
import { getMessageType } from "../../utils/baileys-helpers";

interface Session extends WASocket {
  id?: number;
}

const SyncUnreadMessagesWbot = async (
  wbot: Session,
  tenantId: number | string
): Promise<void> => {
  try {
    const store = (wbot as any).store;
    if (!store) return;

    const chats = getChats(store);

    await Promise.all(
      chats.map(async chat => {
        if (chat.unreadCount && chat.unreadCount > 0) {
          const jid = chat.id;

          const messages = getMessages(store, jid, chat.unreadCount);

          if (jid.includes("@g.us")) {
            return;
          }

          const contact = await VerifyContact(jid, wbot, tenantId);
          const ticket = await FindOrCreateTicketService({
            contact,
            whatsappId: wbot.id!,
            unreadMessages: chat.unreadCount,
            tenantId,
            isSync: true,
            channel: "whatsapp"
          });

          if (ticket?.isCampaignMessage || ticket?.isFarewellMessage) {
            return;
          }

          for (let i = 0; i < messages.length; i++) {
            const msg = messages[i];
            const msgType = getMessageType(msg);
            const hasMedia =
              msgType === "image" ||
              msgType === "video" ||
              msgType === "audio" ||
              msgType === "sticker" ||
              msgType === "document";

            if (hasMedia) {
              await VerifyMediaMessage(msg, ticket, contact, wbot);
            } else {
              await VerifyMessage(msg, ticket, contact);
            }

            if (i === messages.length - 1) {
              await VerifyStepsChatFlowTicket(msg, ticket);

              const apiConfig: any = ticket.apiConfig || {};
              if (
                !msg.key.fromMe &&
                !ticket.isGroup &&
                !ticket.answered &&
                apiConfig?.externalKey &&
                apiConfig?.urlMessageStatus
              ) {
                const payload = {
                  timestamp: Date.now(),
                  msg,
                  messageId: msg.key.id,
                  ticketId: ticket.id,
                  externalKey: apiConfig?.externalKey,
                  authToken: apiConfig?.authToken,
                  type: "hookMessage"
                };
                Queue.add("WebHooksAPI", {
                  url: apiConfig.urlMessageStatus,
                  type: payload.type,
                  payload
                });
              }
            }
          }
        }
      })
    );
  } catch (error) {
    logger.error("Erro ao syncronizar mensagens", error);
  }
};

export default SyncUnreadMessagesWbot;
