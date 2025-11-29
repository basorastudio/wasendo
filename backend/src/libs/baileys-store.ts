import {
    WASocket,
    BaileysEventMap,
    Contact,
    Chat,
    PresenceData,
    proto
} from "@whiskeysockets/baileys";
import { logger } from "../utils/logger";

export interface BaileysStore {
    contacts: { [id: string]: Contact };
    chats: { [id: string]: Chat };
    messages: { [jid: string]: { [id: string]: proto.IWebMessageInfo } };
    presences: { [jid: string]: PresenceData };
}

/**
 * Create a simple in-memory store for Baileys
 * Stores contacts, chats, messages, and presences
 */
export const makeInMemoryStore = (): BaileysStore => {
    const store: BaileysStore = {
        contacts: {},
        chats: {},
        messages: {},
        presences: {}
    };

    return store;
};

/**
 * Bind store to socket events
 * @param sock - WASocket instance
 * @param store - BaileysStore instance
 */
export const bindStoreToSocket = (
    sock: WASocket,
    store: BaileysStore
): void => {
    // Update contacts
    sock.ev.on("contacts.update", (updates: Partial<Contact>[]) => {
        for (const contact of updates) {
            const id = contact.id;
            if (id && store.contacts[id]) {
                store.contacts[id] = { ...store.contacts[id], ...contact };
            } else if (id) {
                store.contacts[id] = contact as Contact;
            }
        }
    });

    // Messaging History (Initial Sync)
    sock.ev.on("messaging-history.set", ({ contacts, chats, isLatest }) => {
        if (contacts) {
            for (const contact of contacts) {
                const id = contact.id;
                if (id) {
                    store.contacts[id] = contact;
                }
            }
            logger.info(`Loaded ${contacts.length} contacts`);
        }
        if (chats) {
            for (const chat of chats) {
                const id = chat.id;
                if (id) {
                    store.chats[id] = chat;
                }
            }
            logger.info(`Loaded ${chats.length} chats`);
        }
    });

    // Update chats
    sock.ev.on("chats.update", (updates: Partial<Chat>[]) => {
        for (const update of updates) {
            const id = update.id;
            if (id && store.chats[id]) {
                store.chats[id] = { ...store.chats[id], ...update };
            }
        }
    });

    // Delete chats
    sock.ev.on("chats.delete", deletions => {
        for (const deletion of deletions) {
            if (store.chats[deletion]) {
                delete store.chats[deletion];
            }
        }
    });

    // Upsert messages
    sock.ev.on("messages.upsert", ({ messages, type }) => {
        for (const msg of messages) {
            const jid = msg.key.remoteJid;
            const id = msg.key.id;

            if (jid && id) {
                if (!store.messages[jid]) {
                    store.messages[jid] = {};
                }
                store.messages[jid][id] = msg;
            }
        }
    });

    // Update messages
    sock.ev.on("messages.update", updates => {
        for (const update of updates) {
            const jid = update.key.remoteJid;
            const id = update.key.id;

            if (jid && id && store.messages[jid] && store.messages[jid][id]) {
                store.messages[jid][id] = {
                    ...store.messages[jid][id],
                    ...update.update
                };
            }
        }
    });

    // Delete messages
    sock.ev.on("messages.delete", deletion => {
        if ("keys" in deletion) {
            // Delete specific messages
            for (const key of deletion.keys) {
                const jid = key.remoteJid;
                const id = key.id;
                if (jid && id && store.messages[jid] && store.messages[jid][id]) {
                    delete store.messages[jid][id];
                }
            }
        } else if ("jid" in deletion) {
            // Delete all messages from a JID
            if (store.messages[deletion.jid]) {
                delete store.messages[deletion.jid];
            }
        }
    });

    // Update presence
    sock.ev.on("presence.update", ({ id, presences }) => {
        store.presences[id] = presences[id];
    });

    logger.info("Store bound to socket events");
};

/**
 * Get contact by JID from store
 * @param store - BaileysStore instance
 * @param jid - WhatsApp JID
 */
export const getContact = (store: BaileysStore, jid: string): Contact | undefined => {
    return store.contacts[jid];
};

/**
 * Get all contacts from store
 * @param store - BaileysStore instance
 */
export const getContacts = (store: BaileysStore): Contact[] => {
    return Object.values(store.contacts);
};

/**
 * Get chat by JID from store
 * @param store - BaileysStore instance
 * @param jid - WhatsApp JID
 */
export const getChat = (store: BaileysStore, jid: string): Chat | undefined => {
    return store.chats[jid];
};

/**
 * Get all chats from store
 * @param store - BaileysStore instance
 */
export const getChats = (store: BaileysStore): Chat[] => {
    return Object.values(store.chats);
};

/**
 * Get messages for a JID from store
 * @param store - BaileysStore instance
 * @param jid - WhatsApp JID
 * @param limit - Optional limit
 */
export const getMessages = (
    store: BaileysStore,
    jid: string,
    limit?: number
): proto.IWebMessageInfo[] => {
    const messages = store.messages[jid];
    if (!messages) return [];

    const msgs = Object.values(messages).sort((a, b) => {
        const t1 = (a.messageTimestamp as number) || 0;
        const t2 = (b.messageTimestamp as number) || 0;
        return t1 - t2;
    });

    if (limit) {
        return msgs.slice(-limit);
    }
    return msgs;
};

/**
 * Get message by JID and message ID from store
 * @param store - BaileysStore instance
 * @param jid - WhatsApp JID
 * @param messageId - Message ID
 */
export const getMessage = (
    store: BaileysStore,
    jid: string,
    messageId: string
): proto.IWebMessageInfo | undefined => {
    return store.messages[jid]?.[messageId];
};
