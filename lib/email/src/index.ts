export { encrypt, decrypt } from "./encryption";
export { getMailer, invalidateMailerCache } from "./mailer";
export { sendEmail } from "./send";
export type { TemplateKey, TemplateData, SendResult, Logger } from "./types";
export { EMAIL_CATALOG, renderCatalogEntry, type CatalogEntry, type EmailArea } from "./catalog";
