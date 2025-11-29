/* eslint-disable @typescript-eslint/no-explicit-any */
import { join } from "path";
import fs from "fs";
import mime from "mime-types";
import { logger } from "../utils/logger";
import { getWbot } from "../libs/wbot";
import CampaignContacts from "../models/CampaignContacts";
import { proto } from "@whiskeysockets/baileys";

export default {
  key: "SendMessageWhatsappCampaign",
  options: {
    delay: 15000,
    attempts: 10,
    removeOnComplete: true,
    // removeOnFail: true,
    backoff: {
      type: "fixed",
      delay: 60000 * 5 // 5 min
    }
  },
  // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
  async handle({ data }: any) {
    try {
      const wbot = getWbot(data.whatsappId);
      let message: proto.IWebMessageInfo | undefined;
      const jid = `${data.number}@s.whatsapp.net`;

      if (data.mediaUrl) {
        const customPath = join(__dirname, "..", "..", "public");
        const mediaPath = join(customPath, data.mediaName);
        const mimetype = mime.lookup(mediaPath);
        const fileName = data.mediaName;

        let options: any;
        if (mimetype && mimetype.includes("image")) {
          options = { image: fs.readFileSync(mediaPath), caption: data.message };
        } else if (mimetype && mimetype.includes("video")) {
          options = { video: fs.readFileSync(mediaPath), caption: data.message };
        } else if (mimetype && mimetype.includes("audio")) {
          options = { audio: fs.readFileSync(mediaPath), mimetype: mimetype || "audio/mp4", ptt: true };
        } else {
          options = { document: fs.readFileSync(mediaPath), mimetype: mimetype || "application/octet-stream", fileName };
        }

        message = await wbot.sendMessage(jid, options);
      } else {
        message = await wbot.sendMessage(jid, { text: data.message });
      }

      if (message) {
        await CampaignContacts.update(
          {
            messageId: message.key.id!,
            messageRandom: data.messageRandom,
            body: data.message,
            mediaName: data.mediaName,
            timestamp: Number(message.messageTimestamp),
            jobId: data.jobId
          },
          { where: { id: data.campaignContact.id } }
        );
      }

      return message;
    } catch (error) {
      logger.error(`Error enviar message campaign: ${error}`);
      throw new Error(error);
    }
  }
};
