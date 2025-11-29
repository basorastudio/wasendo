import { WASocket } from "@whiskeysockets/baileys";
import Contact from "../../../models/Contact";
import CreateOrUpdateContactService from "../../ContactServices/CreateOrUpdateContactService";
import { isGroupJid } from "../../../utils/baileys-helpers";
import { getContact } from "../../../libs/baileys-store";

const VerifyContact = async (
  jid: string,
  wbot: WASocket,
  tenantId: string | number
): Promise<Contact> => {
  let profilePicUrl: string | undefined;
  try {
    profilePicUrl = await wbot.profilePictureUrl(jid, "image");
  } catch (error) {
    profilePicUrl = undefined;
  }

  const store = (wbot as any).store;
  const contactInfo = store ? getContact(store, jid) : undefined;
  const isGroup = isGroupJid(jid);

  const contactData = {
    name: contactInfo?.name || contactInfo?.notify || jid.split("@")[0],
    number: jid.split("@")[0],
    profilePicUrl,
    tenantId,
    pushname: contactInfo?.notify || contactInfo?.name || "",
    isUser: !isGroup,
    isWAContact: true,
    isGroup
  };

  const contact = await CreateOrUpdateContactService(contactData);

  return contact;
};

export default VerifyContact;
