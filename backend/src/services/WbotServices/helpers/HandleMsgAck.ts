import { proto } from "@whiskeysockets/baileys";
import Message from "../../../models/Message";
import Ticket from "../../../models/Ticket";
import { logger } from "../../../utils/logger";
import CampaignContacts from "../../../models/CampaignContacts";
import ApiMessage from "../../../models/ApiMessage";
import socketEmit from "../../../helpers/socketEmit";
import Queue from "../../../libs/Queue";

const mapStatus = (status: proto.WebMessageInfo.Status): number => {
  switch (status) {
    case proto.WebMessageInfo.Status.PENDING: return 0;
    case proto.WebMessageInfo.Status.SERVER_ACK: return 1;
    case proto.WebMessageInfo.Status.DELIVERY_ACK: return 2;
    case proto.WebMessageInfo.Status.READ: return 3;
    case proto.WebMessageInfo.Status.PLAYED: return 4;
    default: return 0;
  }
};

const HandleMsgAck = async (msg: { key: proto.IMessageKey, update: Partial<proto.IWebMessageInfo> }, status: proto.WebMessageInfo.Status) => {
  await new Promise(r => setTimeout(r, 500));

  try {
    const ack = mapStatus(status);
    const messageId = msg.key.id;

    if (!messageId) return;

    const messageToUpdate = await Message.findOne({
      where: { messageId },
      include: [
        "contact",
        {
          model: Ticket,
          as: "ticket",
          attributes: ["id", "tenantId", "apiConfig"]
        },
        {
          model: Message,
          as: "quotedMsg",
          include: ["contact"]
        }
      ]
    });

    if (messageToUpdate) {
      await messageToUpdate.update({ ack });
      const { ticket } = messageToUpdate;
      socketEmit({
        tenantId: ticket.tenantId,
        type: "chat:ack",
        payload: messageToUpdate
      });

      const apiConfig: any = ticket.apiConfig || {};
      if (apiConfig?.externalKey && apiConfig?.urlMessageStatus) {
        const payload = {
          ack,
          messageId,
          ticketId: ticket.id,
          externalKey: apiConfig?.externalKey,
          authToken: apiConfig?.authToken,
          type: "hookMessageStatus"
        };
        Queue.add("WebHooksAPI", {
          url: apiConfig.urlMessageStatus,
          type: payload.type,
          payload
        });
      }
    }

    const messageAPI = await ApiMessage.findOne({
      where: { messageId }
    });

    if (messageAPI) {
      await messageAPI.update({ ack });
    }

    const messageCampaign = await CampaignContacts.findOne({
      where: { messageId }
    });

    if (messageCampaign) {
      await messageCampaign.update({ ack });
    }
  } catch (err) {
    logger.error(err);
  }
};

export default HandleMsgAck;
