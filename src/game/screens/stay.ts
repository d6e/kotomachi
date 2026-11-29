// The ryokan in Hakone: waking up there, your room and yukata, the front desk, resting in
// the room, and what each conversation there changes about the stay.

import type { Game } from '../game.ts';
import type { ScenarioRun } from '../../scenario/engine.ts';
import { washitsuFor } from '../../town/rooms.ts';
import { canWaitForDinner, checkIn, checkInVariant, checkOut, CHECK_IN_FROM, CHECK_IN_UNTIL, frontDesk, inYukata, roomState, stayPhase, STAY_PRICE } from '../ryokan.ts';
import { scenarioById } from '../content.ts';
import { formatClock } from '../state.ts';
import { yen } from '../format.ts';

/** Where a day starts: at home, or on the futon at the ryokan the morning after a night there. */
export function wake(game: Game): void {
  refreshStay(game);
  if (stayPhase(game.g) === 'morning') game.town.wakeAt('washitsu');
  else game.town.resetPlayer();
}

/** Your room at the ryokan and what you're wearing, as the stay has them now. */
export function refreshStay(game: Game): void {
  game.town.setRoom('washitsu', washitsuFor(roomState(game.g, game.g.minutes)));
  game.town.setOutfit(inYukata(game.g) ? 'yukata' : 'clothes');
}

/** Talking to the 女将 at the front desk: check in, check out, or a word about your stay. */
export function atFrontDesk(game: Game): void {
  const desk = frontDesk(game.g, game.g.minutes);
  if (desk === 'checkin') return game.startScenario(scenarioById['ryokan_checkin']!, checkInVariant(game.g.minutes));
  if (desk === 'checkout') return game.startScenario(scenarioById['ryokan_checkout']!, 'stay');
  if (desk === 'staying') {
    const dinner = game.g.stay && !game.g.stay.dined ? ` Dinner is at ${formatClock(game.g.stay.dinner)}, in your room.` : '';
    return game.toast(`Your room is upstairs (二階), and the big bath is through the noren (温泉).${dinner}`);
  }
  if (desk === 'early') return game.toast(`Check-in starts at ${formatClock(CHECK_IN_FROM)}. Have a look around and come back then.`);
  if (desk === 'late') return game.toast(`It's too late to check in tonight: the last check-in is at ${formatClock(CHECK_IN_UNTIL)}.`);
  game.toast(`A night here is ${yen(STAY_PRICE)} with dinner and breakfast, paid when you check out. You have ${yen(game.g.money)}.`);
}

/** At the low table in your room: wait for dinner, or just sit a while. */
export function restInRoom(game: Game): void {
  if (canWaitForDinner(game.g, game.g.minutes) && game.g.stay) {
    game.g.minutes = game.g.stay.dinner;
    refreshStay(game);
    game.renderHud(true);
    game.toast(`You drink tea and watch the mountains until ${formatClock(game.g.stay.dinner)}. Someone knocks: dinner is here.`);
    return;
  }
  if (stayPhase(game.g) === 'morning') return game.toast('Breakfast is finished. Check out at the front desk downstairs when you are ready.');
  if (game.g.stay?.dined) return game.toast('The futon is laid out. Go to bed when you are ready, or have one more bath first.');
  game.toast('You sit at the low table for a while.');
}

/** What a finished conversation at the ryokan changes about your stay, and what to say about it. */
export function afterStayScenario(game: Game, run: ScenarioRun): string | null {
  const id = run.def.id;
  if (id === 'ryokan_checkin' && run.ended) {
    const stay = checkIn(game.g, game.g.minutes);
    // Dinner is when the conversation said it would be.
    stay.dinner = run.variant.id === 'six' ? 18 * 60 : 19 * 60;
    game.g.today.promotions.push('You checked in at the ryokan in 箱根.');
    return `Checked in. Your room is upstairs (二階): someone will show you round. Dinner is at ${formatClock(stay.dinner)}.`;
  }
  if (!game.g.stay) return null;
  if (id === 'ryokan_room' && run.ended) {
    game.g.stay.shown = true;
    return `You change into the yukata, left over right. The big bath is downstairs (温泉), and dinner comes at ${formatClock(game.g.stay.dinner)}. Sit at the low table to wait for it.`;
  }
  if (id === 'ryokan_dinner' && run.ended) {
    game.g.stay.dined = true;
    return 'The futon is laid out. Go to bed when you are ready, or have one more bath first.';
  }
  // Once the bill is paid you've checked out, even if you didn't stay for the goodbyes.
  if (id === 'ryokan_checkout' && (run.ended || run.moneySpent > 0)) {
    checkOut(game.g);
    game.g.today.promotions.push(`A night at the ryokan in 箱根 (${yen(STAY_PRICE)}).`);
    return 'Checked out. You change back into your own clothes. The train home leaves from the platform.';
  }
  return null;
}
