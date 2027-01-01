import { z } from "zod";

const mailbox = z.email();
const sendingDomain = "send.boomotech.com.au";

export function isMailbox(address: string) {
  return mailbox.safeParse(address).success;
}

export function validSender(from: string) {
  if (/[\r\n]/.test(from)) return false;
  const address = /^(?:[^<>@]+\s+)?<([^<>]+)>$/.exec(from.trim())?.[1] ?? from.trim();
  return isMailbox(address) && address.split("@")[1].toLowerCase() === sendingDomain;
}
