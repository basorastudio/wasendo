import { proto, WASocket, jidNormalizedUser, areJidsSameUser, downloadMediaMessage as baileysDownloadMediaMessage } from "@whiskeysockets/baileys";
import { logger } from "./logger";

/**
 * Normalize a phone number to WhatsApp JID format
 * @param number - Phone number (with or without country code)
 * @returns Normalized JID (e.g., "5511999999999@s.whatsapp.net")
 */
export const formatNumberToJid = (number: string): string => {
    // Remove all non-numeric characters
    const cleaned = number.replace(/\D/g, "");

    // Add @s.whatsapp.net suffix for individual chats
    return `${cleaned}@s.whatsapp.net`;
};

/**
 * Extract phone number from JID
 * @param jid - WhatsApp JID
 * @returns Phone number without suffix
 */
export const extractNumberFromJid = (jid: string): string => {
    return jid.split("@")[0];
};

/**
 * Check if JID is a group
 * @param jid - WhatsApp JID
 * @returns boolean
 */
export const isGroupJid = (jid: string): boolean => {
    return jid.endsWith("@g.us");
};

/**
 * Check if JID is a broadcast
 * @param jid - WhatsApp JID
 * @returns boolean
 */
export const isBroadcastJid = (jid: string): boolean => {
    return jid.endsWith("@broadcast");
};

/**
 * Check if JID is an individual chat
 * @param jid - WhatsApp JID
 * @returns boolean
 */
export const isIndividualJid = (jid: string): boolean => {
    return jid.endsWith("@s.whatsapp.net");
};

/**
 * Get message type from Baileys message
 * @param message - Baileys WebMessageInfo
 * @returns Message type string
 */
export const getMessageType = (message: proto.IWebMessageInfo): string => {
    const msg = message.message;

    if (!msg) return "unknown";

    if (msg.conversation) return "text";
    if (msg.extendedTextMessage) return "text";
    if (msg.imageMessage) return "image";
    if (msg.videoMessage) return "video";
    if (msg.audioMessage) return "audio";
    if (msg.documentMessage) return "document";
    if (msg.stickerMessage) return "sticker";
    if (msg.locationMessage) return "location";
    if (msg.liveLocationMessage) return "liveLocation";
    if (msg.contactMessage) return "contact";
    if (msg.contactsArrayMessage) return "contactArray";
    if (msg.buttonsResponseMessage) return "buttonsResponse";
    if (msg.listResponseMessage) return "listResponse";
    if (msg.templateButtonReplyMessage) return "templateButtonReply";
    if (msg.reactionMessage) return "reaction";
    if (msg.pollCreationMessage) return "poll";
    if (msg.pollUpdateMessage) return "pollUpdate";

    return "unknown";
};

/**
 * Get text content from Baileys message
 * @param message - Baileys WebMessageInfo
 * @returns Text content or empty string
 */
export const getMessageText = (message: proto.IWebMessageInfo): string => {
    const msg = message.message;

    if (!msg) return "";

    if (msg.conversation) return msg.conversation;
    if (msg.extendedTextMessage && msg.extendedTextMessage.text) {
        return msg.extendedTextMessage.text;
    }
    if (msg.imageMessage && msg.imageMessage.caption) {
        return msg.imageMessage.caption;
    }
    if (msg.videoMessage && msg.videoMessage.caption) {
        return msg.videoMessage.caption;
    }
    if (msg.documentMessage && msg.documentMessage.caption) {
        return msg.documentMessage.caption;
    }
    if (msg.buttonsResponseMessage && msg.buttonsResponseMessage.selectedButtonId) {
        return msg.buttonsResponseMessage.selectedButtonId;
    }
    if (msg.listResponseMessage && msg.listResponseMessage.singleSelectReply) {
        return msg.listResponseMessage.singleSelectReply.selectedRowId || "";
    }
    if (msg.templateButtonReplyMessage && msg.templateButtonReplyMessage.selectedId) {
        return msg.templateButtonReplyMessage.selectedId;
    }

    return "";
};

/**
 * Check if message is from me
 * @param message - Baileys WebMessageInfo
 * @returns boolean
 */
export const isMessageFromMe = (message: proto.IWebMessageInfo): boolean => {
    return message.key.fromMe || false;
};

/**
 * Get quoted message if exists
 * @param message - Baileys WebMessageInfo
 * @returns Quoted message context or undefined
 */
export const getQuotedMessage = (
    message: proto.IWebMessageInfo
): proto.IContextInfo | undefined => {
    const msg = message.message;

    if (!msg) return undefined;

    if (msg.extendedTextMessage && msg.extendedTextMessage.contextInfo) {
        return msg.extendedTextMessage.contextInfo;
    }
    if (msg.imageMessage && msg.imageMessage.contextInfo) {
        return msg.imageMessage.contextInfo;
    }
    if (msg.videoMessage && msg.videoMessage.contextInfo) {
        return msg.videoMessage.contextInfo;
    }
    if (msg.documentMessage && msg.documentMessage.contextInfo) {
        return msg.documentMessage.contextInfo;
    }
    if (msg.audioMessage && msg.audioMessage.contextInfo) {
        return msg.audioMessage.contextInfo;
    }

    return undefined;
};

/**
 * Download media from message
 * @param sock - WASocket instance
 * @param message - Baileys WebMessageInfo
 * @returns Buffer or undefined
 */
export const downloadMediaMessage = async (
    sock: WASocket,
    message: proto.IWebMessageInfo
): Promise<Buffer | undefined> => {
    try {
        const msg = message.message;
        if (!msg) return undefined;

        const mediaMessage =
            msg.imageMessage ||
            msg.videoMessage ||
            msg.audioMessage ||
            msg.documentMessage ||
            msg.stickerMessage;

        if (!mediaMessage) return undefined;

        const buffer = await baileysDownloadMediaMessage(
            message,
            "buffer",
            {},
            {
                logger: logger as any,
                reuploadRequest: sock.updateMediaMessage
            }
        );
        return buffer as Buffer;
    } catch (error) {
        logger.error(`Error downloading media: ${error}`);
        return undefined;
    }
};

/**
 * Check if two JIDs are the same
 * @param jid1 - First JID
 * @param jid2 - Second JID
 * @returns boolean
 */
export const areJidsEqual = (jid1: string, jid2: string): boolean => {
    return areJidsSameUser(jid1, jid2);
};

/**
 * Normalize JID
 * @param jid - JID to normalize
 * @returns Normalized JID
 */
export const normalizeJid = (jid: string): string => {
    return jidNormalizedUser(jid);
};

/**
 * Get message timestamp
 * @param message - Baileys WebMessageInfo
 * @returns Timestamp in seconds
 */
export const getMessageTimestamp = (message: proto.IWebMessageInfo): number => {
    return message.messageTimestamp
        ? typeof message.messageTimestamp === "number"
            ? message.messageTimestamp
            : Number(message.messageTimestamp)
        : Date.now() / 1000;
};

/**
 * Get participant from message (for group messages)
 * @param message - Baileys WebMessageInfo
 * @returns Participant JID or undefined
 */
export const getMessageParticipant = (
    message: proto.IWebMessageInfo
): string | undefined => {
    return message.participant || message.key.participant || undefined;
};

/**
 * Format media mimetype
 * @param message - Baileys WebMessageInfo
 * @returns Mimetype or undefined
 */
export const getMessageMimetype = (message: proto.IWebMessageInfo): string | undefined => {
    const msg = message.message;
    if (!msg) return undefined;

    if (msg.imageMessage) return msg.imageMessage.mimetype || undefined;
    if (msg.videoMessage) return msg.videoMessage.mimetype || undefined;
    if (msg.audioMessage) return msg.audioMessage.mimetype || undefined;
    if (msg.documentMessage) return msg.documentMessage.mimetype || undefined;
    if (msg.stickerMessage) return msg.stickerMessage.mimetype || undefined;

    return undefined;
};

/**
 * Get filename from document message
 * @param message - Baileys WebMessageInfo
 * @returns Filename or undefined
 */
export const getDocumentFilename = (message: proto.IWebMessageInfo): string | undefined => {
    const msg = message.message;
    if (!msg) return undefined;

    if (msg.documentMessage) return msg.documentMessage.fileName || undefined;

    return undefined;
};
