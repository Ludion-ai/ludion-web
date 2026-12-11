export interface SoonPerson {
  login: string;
  handle: string;
  operator: boolean;
}
export const SOON_PEOPLE: { member: SoonPerson; leaver: SoonPerson; pageLeaver: SoonPerson; operator: SoonPerson };
export function soonPeopleSql(): string;
