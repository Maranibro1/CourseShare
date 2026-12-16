import { SPORT_BY_ID } from '../data/sports';
import { pick } from './rng';
import type { Person, Profile } from './types';

/** A short, friendly reply from someone in the sample community, based on what was said. */
export function replyFor(person: Person, me: Profile, text: string, r: () => number): string {
  const t = text.toLowerCase();
  const first = me.name.split(' ')[0];
  const sportName = SPORT_BY_ID[person.sport].name.toLowerCase();
  const isCoach = person.roles.includes('coach');

  if (/\b(hi|hey|hello|yo|sup|jambo|habari)\b/.test(t) && t.length < 30) {
    return pick(r, [`Hey ${first}! 👋`, `Hi ${first}, what's up?`, `Hello! Good to hear from you.`]);
  }
  if (/tryout|trial|join|spot|team|recruit/.test(t)) {
    return isCoach
      ? pick(r, [
          `We're always looking. Apply through the opportunity page with your card and I'll take a look.`,
          `Keep your card updated and post a highlight. I check applications every week.`,
          `Come to our next open session. Bring water and be early!`,
        ])
      : pick(r, [`I heard they're short a ${me.position}. You should apply!`, `Tryouts are tough but you've got this 💪`]);
  }
  if (/train|drill|practice|improve|better|tips?|advice/.test(t)) {
    return isCoach
      ? pick(r, [
          `Master the basics first. Do your plan every day and film yourself once a week.`,
          `Work on your weaker side. That's what separates good from great in ${sportName}.`,
          `Consistency beats intensity. Small sessions, every day.`,
        ])
      : pick(r, [`I do the sprint ladder twice a week, it really helped!`, `Film study helped me most honestly.`, `Let's train together sometime!`]);
  }
  if (/game|match|play|saturday|sunday|weekend/.test(t)) {
    return pick(r, [`See you on game day! 🔥`, `I'll be there. Let's get the win.`, `Can't wait. Bring the energy!`]);
  }
  if (/thank|thanks|asante|cheers/.test(t)) {
    return pick(r, [`Anytime! 🙌`, `No problem at all.`, `You got it, ${first}.`]);
  }
  if (t.includes('?')) {
    return pick(r, [`Good question, let me get back to you on that.`, `Hmm, I think so! Let's talk more at training.`, `Not sure yet, I'll let you know.`]);
  }
  return pick(r, [`👍`, `Sounds good!`, `Nice, keep it up ${first}!`, `Love the energy 🔥`, `Let's go!`]);
}
