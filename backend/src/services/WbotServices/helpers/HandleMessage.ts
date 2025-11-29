import { proto, WASocket } from "@whiskeysockets/baileys";
import Contact from "../../../models/Contact";
import { logger } from "../../../utils/logger";
import FindOrCreateTicketService from "../../TicketServices/FindOrCreateTicketService";
import ShowWhatsAppService from "../../WhatsappService/ShowWhatsAppService";
import IsValidMsg from "./IsValidMsg";
import VerifyContact from "./VerifyContact";
import VerifyMediaMessage from "./VerifyMediaMessage";
import VerifyMessage from "./VerifyMessage";
import verifyBusinessHours from "./VerifyBusinessHours";
import VerifyStepsChatFlowTicket from "../../ChatFlowServices/VerifyStepsChatFlowTicket";
import Queue from "../../../libs/Queue";
import Setting from "../../../models/Setting";
import {
  getMessageType,
  isGroupJid,
  isBroadcastJid,
  isMessageFromMe
} from "../../../utils/baileys-helpers";

interface Session extends WASocket {
  id: number;
}

const HandleMessage = async (
  msg: proto.IWebMessageInfo,
  wbot: Session
): Promise<void> => {
  return new Promise<void>((resolve, reject) => {
    (async () => {
      if (!IsValidMsg(msg)) {
        return;
      }

      const whatsapp = await ShowWhatsAppService({ id: wbot.id });
      const { tenantId } = whatsapp;

      const remoteJid = msg.key.remoteJid!;
      const isGroup = isGroupJid(remoteJid);
      const isBroadcast = isBroadcastJid(remoteJid);

      const Settingdb = await Setting.findOne({
        where: { key: "ignoreGroupMsg", tenantId }
      });

      if (
        Settingdb?.value === "enabled" &&
        (isGroup || isBroadcast)
      ) {
        return;
      }

      try {
        let msgContactJid: string;
        let groupContact: Contact | undefined;
        const fromMe = isMessageFromMe(msg);

        if (fromMe) {
          msgContactJid = remoteJid;
        } else {
          msgContactJid = remoteJid;
          if (isGroup) {
            msgContactJid = msg.key.participant || msg.participant || remoteJid;
          }
        }

        if (isGroup) {
          const groupJid = remoteJid;
          groupContact = await VerifyContact(groupJid, wbot, tenantId);
        }

        const contact = await VerifyContact(msgContactJid, wbot, tenantId);
        const unreadMessages = fromMe ? 0 : 1;

        const ticket = await FindOrCreateTicketService({
          contact,
          whatsappId: wbot.id!,
          unreadMessages,
          tenantId,
          groupContact,
          msg,
          channel: "whatsapp"
        });

        if (ticket?.isCampaignMessage || ticket?.isFarewellMessage) {
          resolve();
          return;
        }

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

        const isBusinessHours = await verifyBusinessHours(msg, ticket);

        if (isBusinessHours) await VerifyStepsChatFlowTicket(msg, ticket);

        const apiConfig: any = ticket.apiConfig || {};
        if (
          !fromMe &&
          !isGroup &&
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

        resolve();
      } catch (err) {
        logger.error(err);
        reject(err);
      }
    })();
  });
};

export default HandleMessage;
