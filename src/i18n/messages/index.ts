import accounts from "./accounts";
import auth from "./auth";
import common from "./common";
import labels from "./labels";
import tx from "./tx";
import entry from "./entry";
import smart from "./smart";
import dashboard from "./dashboard";
import money from "./money";
import recurring from "./recurring";
import savings from "./savings";
import card from "./card";
import investments from "./investments";
import reports from "./reports";
import tools from "./tools";
import offline from "./offline";
import insights from "./insights";
import exportsMsgs from "./exports";
import settings from "./settings";
import shell from "./shell";
import pockets from "./pockets";
import guide from "./guide";
import workspaces from "./workspaces";
import rules from "./rules";
import activity from "./activity";
import inbox from "./inbox";
import oauth from "./oauth";

// Tambahkan berkas pesan baru di sini; kunci id & en dipastikan sama oleh defineMessages + tes paritas.
const files = [common, auth, shell, settings, labels, accounts, tx, entry, smart, dashboard, money, recurring, savings, investments, card, reports, tools, offline, insights, exportsMsgs, pockets, guide, workspaces, inbox, oauth, rules, activity] as const;

type Union<T> = (T extends unknown ? (x: T) => void : never) extends (x: infer I) => void ? I : never;
type IdAll = Union<(typeof files)[number]["id"]>;
export type MsgKey = keyof IdAll & string;

const merge = (l: "id" | "en") => Object.assign({}, ...files.map((f) => f[l])) as Record<MsgKey, string>;
export const MESSAGES = { id: merge("id"), en: merge("en") };
