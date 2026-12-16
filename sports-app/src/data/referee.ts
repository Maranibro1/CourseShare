import type { SportId } from './sports';
import { EXTRA, NEW_COURSES } from './referee-more';

export interface Lesson {
  title: string;
  points: string[];
}

export interface Question {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Incident {
  title: string;
  scene: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Course {
  sport: SportId;
  rulebook: string;
  lessons: Lesson[];
  quiz: Question[];
  incidents: Incident[];
}

/**
 * Referee training. Rules follow the main international rulebooks named in `rulebook`;
 * local leagues can differ, and the app says so on the course page.
 */
const BASE_COURSES: Course[] = [
  {
    sport: 'soccer',
    rulebook: 'IFAB Laws of the Game',
    lessons: [
      {
        title: 'The field and the match',
        points: [
          'Each team has 11 players, one of them the goalkeeper. A match can’t start or continue if a team has fewer than 7.',
          'A match is two halves of 45 minutes. The referee adds time for stoppages.',
          'The ball is out of play only when the whole ball has crossed the goal line or touchline.',
          'A goal is scored when the whole ball crosses the goal line between the posts and under the crossbar.',
        ],
      },
      {
        title: 'Offside',
        points: [
          'A player is in an offside position if any part of the head, body or feet is in the opponents’ half and nearer the goal line than both the ball and the second-last opponent.',
          'Being in an offside position is not an offence. It is penalised only if the player becomes involved in active play.',
          'There is no offside offence from a goal kick, a throw-in or a corner kick.',
          'Arms and hands are not counted when judging offside position.',
        ],
      },
      {
        title: 'Fouls and free kicks',
        points: [
          'Kicking, tripping, pushing, charging or holding an opponent carelessly or recklessly gives a direct free kick.',
          'A direct free kick offence by a defender inside their own penalty area gives a penalty kick.',
          'A penalty kick is taken from the penalty mark, 11 metres (12 yards) from goal.',
          'Deliberately handling the ball is an offence for everyone except the goalkeeper inside their own penalty area.',
        ],
      },
      {
        title: 'Cards',
        points: [
          'A yellow card is a caution, for example for unsporting behaviour or persistent fouls.',
          'A second yellow card in the same match means a red card: the player is sent off.',
          'Serious foul play, violent conduct and denying an obvious goal-scoring opportunity by handball are red-card offences.',
          'A sent-off player can’t be replaced.',
        ],
      },
      {
        title: 'Restarts',
        points: [
          'Ball out over the touchline: throw-in to the team that didn’t touch it last.',
          'Out over the goal line, last touched by an attacker: goal kick. Last touched by a defender: corner kick.',
          'Opponents must be at least 9.15 metres (10 yards) from the ball at a free kick until it is in play.',
          'A throw-in must be taken with both hands, from behind and over the head, with part of each foot on or behind the line.',
        ],
      },
    ],
    quiz: [
      { q: 'When is a goal scored?', options: ['When most of the ball crosses the line', 'When the whole ball crosses the goal line', 'When the ball touches the line'], answer: 1, why: 'The whole ball must cross the goal line between the posts and under the crossbar.' },
      { q: 'A player receives the ball directly from a throw-in while in an offside position. What is the call?', options: ['Offside', 'Play on: no offside from a throw-in', 'Retake the throw-in'], answer: 1, why: 'There is no offside offence from a throw-in, goal kick or corner kick.' },
      { q: 'How far is the penalty mark from goal?', options: ['9.15 metres', '11 metres', '16.5 metres'], answer: 1, why: 'The penalty mark is 11 metres (12 yards) from the goal line.' },
      { q: 'A player gets a second yellow card. What happens?', options: ['A warning', 'They are sent off with a red card', 'They sit out 10 minutes'], answer: 1, why: 'Two cautions in the same match mean a sending-off.' },
      { q: 'A defender trips an attacker inside their own penalty area. What is the restart?', options: ['Indirect free kick', 'Penalty kick', 'Corner kick'], answer: 1, why: 'A direct free kick offence by a defender in their own penalty area gives a penalty kick.' },
      { q: 'The ball goes over the goal line, last touched by a defender. What is the restart?', options: ['Goal kick', 'Corner kick', 'Throw-in'], answer: 1, why: 'Last touched by a defender over their own goal line: corner kick.' },
      { q: 'How far must opponents stand from the ball at a free kick?', options: ['5 metres', '9.15 metres (10 yards)', '11 metres'], answer: 1, why: 'Opponents must be at least 9.15 m (10 yards) away until the ball is in play.' },
      { q: 'What is the fewest players a team can have for the match to continue?', options: ['5', '7', '9'], answer: 1, why: 'A match can’t start or continue if either team has fewer than seven players.' },
    ],
    incidents: [
      { title: 'Through ball', scene: 'An attacker is a step past the last defender when a teammate plays the ball forward. She runs on and scores.', options: ['Goal', 'Offside: indirect free kick to defence', 'Penalty'], answer: 1, why: 'She was nearer the goal line than the second-last opponent when the ball was played and became involved in active play.' },
      { title: 'Last-ditch tackle', scene: 'A defender slides in from behind inside his own box, misses the ball and takes the attacker’s legs.', options: ['Play on', 'Penalty kick', 'Indirect free kick outside the box'], answer: 1, why: 'Tripping is a direct free kick offence; inside the defender’s own penalty area, it’s a penalty.' },
      { title: 'Corner flag', scene: 'An attacker takes a corner kick and a teammate standing behind the defence heads it in.', options: ['Offside', 'Goal: no offside from a corner kick', 'Retake the corner'], answer: 1, why: 'There’s no offside offence directly from a corner kick.' },
      { title: 'Arm on the line', scene: 'A defender on the goal line deliberately punches away a shot that was going in.', options: ['Yellow card and corner', 'Red card and penalty kick', 'Goal is given automatically'], answer: 1, why: 'Denying a goal with a deliberate handball is a sending-off offence, and the restart is a penalty kick.' },
      { title: 'Throw-in', scene: 'A player takes a throw-in with one hand, sidearm.', options: ['Play on', 'Throw-in to the other team', 'Indirect free kick'], answer: 1, why: 'A throw-in must use both hands from behind and over the head; a foul throw goes to the opponents.' },
      { title: 'Wall too close', scene: 'At a free kick, the defensive wall stands 5 metres from the ball and blocks the shot.', options: ['Play on', 'Retake the free kick and caution if it’s repeated', 'Penalty kick'], answer: 1, why: 'Opponents must be 9.15 m away. The kick is retaken; failing to respect the distance is a cautionable offence.' },
    ],
  },
  {
    sport: 'basketball',
    rulebook: 'FIBA Official Basketball Rules',
    lessons: [
      {
        title: 'The game',
        points: [
          'Five players per team are on the court.',
          'FIBA games are four 10-minute quarters; NBA quarters are 12 minutes.',
          'A basket inside the arc is worth 2 points, beyond the three-point line 3 points, and a free throw 1 point.',
          'A game can’t end in a tie: overtime periods of 5 minutes are played until there is a winner.',
        ],
      },
      {
        title: 'Clocks and time rules',
        points: [
          'The team with the ball has 24 seconds to attempt a shot that touches the rim.',
          'The team must move the ball into its frontcourt within 8 seconds.',
          'An attacking player may not stay in the opponents’ restricted area (the key) for more than 3 seconds in a row.',
          'A closely guarded player must pass, shoot or dribble within 5 seconds.',
        ],
      },
      {
        title: 'Violations',
        points: [
          'Travelling: moving the pivot foot illegally while holding the ball.',
          'Double dribble: dribbling again after ending a dribble.',
          'Backcourt: a team in control in its frontcourt may not return the ball to its backcourt.',
          'Goaltending: touching the ball on its way down toward the basket, above the rim, is not allowed. If the defence does it, the basket counts.',
        ],
      },
      {
        title: 'Fouls',
        points: [
          'A personal foul is illegal contact with an opponent, such as pushing, holding or blocking.',
          'A player fouled in the act of shooting gets free throws: 2 for a missed two-pointer, 3 for a missed three-pointer, 1 if the shot goes in.',
          'In FIBA, a player with 5 fouls must leave the game. In the NBA it’s 6.',
          'After a team’s 4th foul in a quarter, every further defensive foul gives the opponents 2 free throws (FIBA).',
        ],
      },
    ],
    quiz: [
      { q: 'How long does a team have to attempt a shot?', options: ['20 seconds', '24 seconds', '30 seconds'], answer: 1, why: 'The shot clock is 24 seconds.' },
      { q: 'How long can an attacker stay in the key?', options: ['3 seconds', '5 seconds', '8 seconds'], answer: 0, why: 'The three-second rule.' },
      { q: 'A shooter is fouled on a three-point attempt that misses. How many free throws?', options: ['1', '2', '3'], answer: 2, why: 'A missed three-point attempt gives 3 free throws.' },
      { q: 'A defender blocks the ball on its way down, above the rim. What is the call?', options: ['Clean block', 'Goaltending: the basket counts', 'Jump ball'], answer: 1, why: 'That’s goaltending; the points are awarded.' },
      { q: 'How many fouls before a player must leave a FIBA game?', options: ['4', '5', '6'], answer: 1, why: 'FIBA disqualifies on the 5th foul (the NBA on the 6th).' },
      { q: 'How long does a team have to bring the ball over half court?', options: ['5 seconds', '8 seconds', '10 seconds'], answer: 1, why: 'FIBA and the NBA both use 8 seconds.' },
      { q: 'A player ends his dribble, then starts dribbling again. What is it?', options: ['Travel', 'Double dribble', 'Legal'], answer: 1, why: 'You can’t dribble again after ending a dribble.' },
      { q: 'The score is tied at the end of the fourth quarter. What happens?', options: ['The game ends in a tie', '5-minute overtime', 'Free-throw shoot-out'], answer: 1, why: 'Overtime periods of 5 minutes until there is a winner.' },
    ],
    incidents: [
      { title: 'And-one', scene: 'A guard drives, is hit on the arm as she shoots a two-pointer, and the ball goes in.', options: ['Basket counts plus 1 free throw', 'No basket, 2 free throws', 'No foul'], answer: 0, why: 'A made basket while fouled counts, with one free throw.' },
      { title: 'Pivot slip', scene: 'A forward catches the ball, then shuffles his pivot foot before passing.', options: ['Travelling', 'Legal', 'Double dribble'], answer: 0, why: 'Moving the pivot foot while holding the ball is travelling.' },
      { title: 'Back over', scene: 'Team A has control in its frontcourt. A player passes back over the half-court line to a teammate in the backcourt.', options: ['Backcourt violation', 'Legal reset', '8-second violation'], answer: 0, why: 'Once in control in the frontcourt, a team may not take the ball back into its backcourt.' },
      { title: 'Camping in the key', scene: 'A center stands in the key for four seconds waiting for a pass while his team has the ball.', options: ['3-second violation', 'Legal', 'Technical foul'], answer: 0, why: 'More than 3 seconds in the key is a violation.' },
      { title: 'Late block', scene: 'A defender swats a lay-up after it has touched the backboard and is coming down above the rim.', options: ['Goaltending: 2 points', 'Clean block', 'Jump ball'], answer: 0, why: 'Touching the ball on its way down above the rim is goaltending.' },
      { title: 'Fifth foul', scene: 'In a FIBA game, a player commits his fifth personal foul.', options: ['He stays in', 'He must leave the game', 'His team gets a technical'], answer: 1, why: 'Five personal fouls disqualify a player under FIBA rules.' },
    ],
  },
  {
    sport: 'football',
    rulebook: 'NFL and NCAA rules (common rules)',
    lessons: [
      {
        title: 'Scoring',
        points: [
          'Touchdown: 6 points.',
          'After a touchdown: a kick through the uprights is 1 point, a two-point conversion is 2.',
          'Field goal: 3 points.',
          'Safety: 2 points, when the offense is tackled in its own end zone.',
        ],
      },
      {
        title: 'Downs',
        points: [
          'Each team has 11 players on the field.',
          'The offense has four downs (plays) to gain 10 yards and earn a new first down.',
          'If they don’t gain 10 yards in four downs, the other team gets the ball.',
          'Teams often punt on fourth down to push the other team back.',
        ],
      },
      {
        title: 'Pre-snap penalties',
        points: [
          'False start: an offensive player moves illegally before the snap. 5 yards, the play is dead.',
          'Offside: a defender is beyond the line of scrimmage when the ball is snapped. 5 yards.',
          'Delay of game: the snap doesn’t happen before the play clock runs out. 5 yards.',
        ],
      },
      {
        title: 'Penalties during the play',
        points: [
          'Holding: illegally grabbing or restricting an opponent. Offensive holding is 10 yards.',
          'Pass interference: illegal contact that stops a player from catching a catchable forward pass.',
          'Intentional grounding: a passer under pressure throws the ball away with no receiver nearby, to avoid a sack.',
          'Only one forward pass is allowed per play, and it must be thrown from behind the line of scrimmage.',
        ],
      },
    ],
    quiz: [
      { q: 'How many points is a touchdown?', options: ['3', '6', '7'], answer: 1, why: 'A touchdown is 6 points; the try afterwards adds 1 or 2.' },
      { q: 'How many points for a field goal?', options: ['2', '3', '4'], answer: 1, why: 'A field goal is worth 3.' },
      { q: 'How many yards must the offense gain for a new first down?', options: ['5', '10', '15'], answer: 1, why: 'Ten yards in four downs.' },
      { q: 'A ball carrier is tackled in his own end zone. What is it?', options: ['Touchback', 'Safety: 2 points to the defense', 'Touchdown'], answer: 1, why: 'That’s a safety, worth 2 points.' },
      { q: 'An offensive lineman flinches before the snap. What is the call?', options: ['Offside', 'False start', 'Holding'], answer: 1, why: 'An illegal move by the offense before the snap is a false start.' },
      { q: 'What is the penalty for offensive holding?', options: ['5 yards', '10 yards', '15 yards'], answer: 1, why: 'Offensive holding is 10 yards.' },
      { q: 'How many forward passes are allowed per play?', options: ['One', 'Two', 'Unlimited'], answer: 0, why: 'One, thrown from behind the line of scrimmage.' },
      { q: 'How many points is a two-point conversion?', options: ['1', '2', '3'], answer: 1, why: 'It’s in the name: 2 points.' },
    ],
    incidents: [
      { title: 'Jump early', scene: 'A defensive end is across the line of scrimmage when the ball is snapped.', options: ['Offside on the defense, 5 yards', 'False start', 'No call'], answer: 0, why: 'A defender beyond the line at the snap is offside.' },
      { title: 'Hands on', scene: 'A cornerback grabs the receiver’s arm before a catchable deep pass arrives, and the pass falls incomplete.', options: ['Defensive pass interference', 'Incomplete, no flag', 'Offensive pass interference'], answer: 0, why: 'Illegal contact that stops a catch on a catchable forward pass is defensive pass interference.' },
      { title: 'Throw-away', scene: 'Under heavy pressure inside the pocket, the quarterback throws the ball into an empty area with no receiver near.', options: ['Intentional grounding', 'Legal throw-away', 'Fumble'], answer: 0, why: 'Throwing the ball away from inside the pocket with no eligible receiver nearby, to avoid a sack, is intentional grounding.' },
      { title: 'Second pass', scene: 'A receiver catches a forward pass beyond the line and throws another forward pass.', options: ['Illegal forward pass', 'Legal play', 'Lateral'], answer: 0, why: 'Only one forward pass per play, from behind the line of scrimmage.' },
      { title: 'Grab and hold', scene: 'An offensive tackle wraps both arms around a pass rusher to stop him.', options: ['Offensive holding, 10 yards', 'No call', 'Unnecessary roughness'], answer: 0, why: 'Grabbing and restricting a defender is offensive holding.' },
      { title: 'Kick after the score', scene: 'After a touchdown, the kicker puts the ball through the uprights.', options: ['1 point', '2 points', '3 points'], answer: 0, why: 'A kicked try after a touchdown is 1 point.' },
    ],
  },
  {
    sport: 'tennis',
    rulebook: 'ITF Rules of Tennis',
    lessons: [
      {
        title: 'Scoring',
        points: [
          'Points in a game go love (0), 15, 30, 40, then game.',
          'At 40-40 (deuce), a player must win two points in a row to win the game.',
          'A set is won by the first player to win 6 games with a 2-game lead.',
          'At 6-6, a tiebreak is usually played: first to 7 points with a 2-point lead.',
        ],
      },
      {
        title: 'Serving',
        points: [
          'The server has two tries to land a serve in the diagonal service box.',
          'Missing both is a double fault: the server loses the point.',
          'A serve that touches the net and then lands in the correct box is a let: that serve is replayed.',
          'Foot fault: the server touches the baseline or the court inside it before hitting the ball.',
        ],
      },
      {
        title: 'During the point',
        points: [
          'A ball that touches any part of the line is in.',
          'The ball may bounce only once before it’s returned.',
          'A player who touches the net or the opponent’s court while the ball is in play loses the point.',
          'A player may not hit the ball before it has crossed the net to their side.',
        ],
      },
    ],
    quiz: [
      { q: 'What comes after 30 in a game?', options: ['45', '40', 'Game'], answer: 1, why: 'Love, 15, 30, 40, game.' },
      { q: 'A serve clips the net and lands in the correct box. What is the call?', options: ['Fault', 'Let: replay that serve', 'Point to server'], answer: 1, why: 'That’s a let: the serve is replayed.' },
      { q: 'A ball lands touching the outer edge of the line. Is it in?', options: ['In', 'Out', 'Replay the point'], answer: 0, why: 'Any part of the ball touching the line is in.' },
      { q: 'Both serves miss. What happens?', options: ['Third serve', 'Double fault: point to receiver', 'Let'], answer: 1, why: 'Two faults are a double fault.' },
      { q: 'At 6-6 in a set, what is usually played?', options: ['Another game', 'A tiebreak', 'The set is drawn'], answer: 1, why: 'Most sets go to a tiebreak at 6-6.' },
      { q: 'A player touches the net during a rally. Result?', options: ['Play on', 'They lose the point', 'Let'], answer: 1, why: 'Touching the net while the ball is in play loses the point.' },
      { q: 'How many points does a standard tiebreak go to?', options: ['5', '7', '10'], answer: 1, why: 'First to 7, winning by 2.' },
      { q: 'At deuce, what does a player need to win the game?', options: ['One point', 'Two points in a row', 'Three points'], answer: 1, why: 'Advantage, then game: two in a row.' },
    ],
    incidents: [
      { title: 'Line call', scene: 'A forehand lands with the edge of the ball touching the baseline.', options: ['In', 'Out', 'Let'], answer: 0, why: 'A ball touching the line is good.' },
      { title: 'Net cord serve', scene: 'A first serve clips the tape and drops into the correct service box.', options: ['Let: replay the first serve', 'Fault', 'Ace'], answer: 0, why: 'A let is replayed, and the server still has a first serve.' },
      { title: 'Over the net', scene: 'At the net, a player reaches over and volleys the ball before it crosses to her side.', options: ['She loses the point', 'Legal volley', 'Let'], answer: 0, why: 'You can’t hit the ball before it crosses the net to your side.' },
      { title: 'Foot on the line', scene: 'The server’s front foot lands on the baseline before contact.', options: ['Foot fault', 'Legal', 'Let'], answer: 0, why: 'Touching the baseline before hitting the serve is a foot fault.' },
      { title: 'Two bounces', scene: 'A player sprints to a drop shot and plays it after the second bounce.', options: ['Point to the opponent', 'Play on', 'Let'], answer: 0, why: 'The ball may bounce only once.' },
      { title: 'Deuce', scene: 'The score is 40-40 and the server wins the next point.', options: ['Game to server', 'Advantage server', 'Deuce again'], answer: 1, why: 'After deuce the next point gives advantage, not the game.' },
    ],
  },
  {
    sport: 'volleyball',
    rulebook: 'FIVB Official Volleyball Rules',
    lessons: [
      {
        title: 'The match',
        points: [
          'Six players per team are on the court.',
          'Every rally scores a point (rally scoring).',
          'Sets are played to 25 points with a 2-point lead. A deciding 5th set is played to 15.',
          'A match is usually best of five sets.',
        ],
      },
      {
        title: 'Contacts',
        points: [
          'A team may touch the ball at most three times before sending it over. A block doesn’t count as one of the three.',
          'A player may not touch the ball twice in a row, except after a block.',
          'The ball may be played with any part of the body.',
          'Catching or throwing the ball is a fault.',
        ],
      },
      {
        title: 'Serving and rotation',
        points: [
          'The server has 8 seconds after the referee’s whistle to serve.',
          'When a team wins the serve back, its players rotate one position clockwise.',
          'A ball landing on the boundary line is in.',
          'The libero is a defensive specialist in a different colour who may not serve, block or attempt to block (FIVB).',
        ],
      },
      {
        title: 'At the net',
        points: [
          'Touching the net between the antennae while playing the ball is a fault.',
          'A blocker may reach over the net only if it doesn’t interfere with the opponents’ play before their attack.',
          'Back-row players may not attack the ball above the height of the net from in front of the attack line.',
        ],
      },
    ],
    quiz: [
      { q: 'How many touches can a team use before sending the ball over?', options: ['2', '3 (a block doesn’t count)', '4'], answer: 1, why: 'Three contacts; a block isn’t counted.' },
      { q: 'What score wins a regular set?', options: ['21 with a 2-point lead', '25 with a 2-point lead', '30'], answer: 1, why: 'Sets go to 25, win by 2. The deciding set goes to 15.' },
      { q: 'A ball lands on the boundary line. In or out?', options: ['In', 'Out', 'Replay'], answer: 0, why: 'The line is part of the court.' },
      { q: 'A player hits the ball twice in a row (no block in between). Result?', options: ['Legal', 'Double contact fault', 'Replay'], answer: 1, why: 'The same player can’t contact the ball twice in a row, except after a block.' },
      { q: 'When does a team rotate?', options: ['After every point', 'When it wins the serve back', 'Each set'], answer: 1, why: 'Rotate clockwise when you win the right to serve.' },
      { q: 'Under FIVB rules, can the libero serve?', options: ['Yes', 'No'], answer: 1, why: 'FIVB rules don’t allow the libero to serve, block or attempt to block. Some national and school leagues do allow libero serving.' },
      { q: 'How long does the server have after the whistle?', options: ['5 seconds', '8 seconds', '10 seconds'], answer: 1, why: 'Eight seconds.' },
      { q: 'A blocker touches the net between the antennae while blocking. Result?', options: ['Net fault', 'Legal', 'Replay'], answer: 0, why: 'Touching the net between the antennae while playing the ball is a fault.' },
    ],
    incidents: [
      { title: 'Four touches', scene: 'Team A digs, sets, then a third player tips it to a fourth who sends it over.', options: ['Four hits: point to Team B', 'Legal', 'Replay'], answer: 0, why: 'Three contacts maximum.' },
      { title: 'Block then hit', scene: 'A middle blocker gets a touch on the block, then plays the ball again as the first contact.', options: ['Legal: a block doesn’t count', 'Double contact', 'Four hits'], answer: 0, why: 'After a block, the blocker may play the next contact.' },
      { title: 'Into the net', scene: 'An outside hitter spikes and her hand brushes the top of the net between the antennae.', options: ['Net fault: point to the other team', 'Legal', 'Replay'], answer: 0, why: 'Touching the net between the antennae while playing the ball is a fault.' },
      { title: 'Chalk flies', scene: 'A serve lands with part of the ball on the end line.', options: ['In: point to serving team', 'Out', 'Replay'], answer: 0, why: 'A ball touching the line is in.' },
      { title: 'Libero block', scene: 'In an FIVB match, the libero jumps at the net and blocks an attack.', options: ['Fault: liberos may not block', 'Legal block', 'Replay'], answer: 0, why: 'Under FIVB rules the libero may not complete a block or attempt one.' },
      { title: 'Caught ball', scene: 'A setter visibly catches the ball and then pushes it out.', options: ['Catch (lift) fault', 'Legal set', 'Replay'], answer: 0, why: 'The ball must be hit, not caught or thrown.' },
    ],
  },
  {
    sport: 'rugby',
    rulebook: 'World Rugby Laws (rugby union)',
    lessons: [
      {
        title: 'Scoring',
        points: [
          'Try: 5 points, by grounding the ball in the opponents’ in-goal area.',
          'Conversion after a try: 2 points.',
          'Penalty goal: 3 points.',
          'Drop goal: 3 points.',
        ],
      },
      {
        title: 'Passing and knock-ons',
        points: [
          'Each team has 15 players. A match is two 40-minute halves.',
          'The ball may not be passed forward. A forward pass gives the opponents a scrum.',
          'A knock-on (losing the ball forward off the hand or arm) also gives the opponents a scrum.',
          'Kicking the ball forward is allowed.',
        ],
      },
      {
        title: 'The tackle',
        points: [
          'Only the ball carrier may be tackled.',
          'A tackle must be below the line of the shoulders. Tackles above it are dangerous and penalised.',
          'A tackled player must release the ball straight away.',
          'The tackler must release the tackled player and roll away.',
        ],
      },
      {
        title: 'Discipline',
        points: [
          'A yellow card sends a player to the sin-bin for 10 minutes.',
          'A red card sends the player off for the rest of the match.',
          'Offside: in general play, a player in front of a teammate who last played the ball must not take part.',
          'Penalties can be kicked at goal, kicked to touch for a lineout, or tapped and run.',
        ],
      },
    ],
    quiz: [
      { q: 'How many points is a try?', options: ['3', '4', '5'], answer: 2, why: 'A try is worth 5 points.' },
      { q: 'What does a forward pass give the opponents?', options: ['Penalty', 'Scrum', 'Lineout'], answer: 1, why: 'A forward pass is a scrum to the opponents.' },
      { q: 'How long is a yellow-card sin-bin?', options: ['5 minutes', '10 minutes', 'The rest of the half'], answer: 1, why: 'Ten minutes.' },
      { q: 'A tackle hits the ball carrier around the neck. What is it?', options: ['Legal', 'High tackle: penalty', 'Scrum'], answer: 1, why: 'Tackles above the line of the shoulders are dangerous play.' },
      { q: 'How many points is a conversion?', options: ['1', '2', '3'], answer: 1, why: 'A conversion adds 2 points.' },
      { q: 'A player loses the ball forward off his hands. What is it?', options: ['Knock-on: scrum to opponents', 'Play on', 'Penalty'], answer: 0, why: 'That’s a knock-on.' },
      { q: 'Can the ball be kicked forward?', options: ['Yes', 'No'], answer: 0, why: 'Kicking forward is allowed; only passing forward is not.' },
      { q: 'How many players per side in rugby union?', options: ['13', '15', '7'], answer: 1, why: 'Fifteen in union (13 in league, 7 in sevens).' },
    ],
    incidents: [
      { title: 'Flat or forward?', scene: 'A centre’s pass clearly travels forward out of his hands to the wing, who runs in.', options: ['Forward pass: scrum to defence', 'Try', 'Penalty to defence'], answer: 0, why: 'A pass that goes forward out of the hands is a forward pass; the opponents get a scrum.' },
      { title: 'Swinging arm', scene: 'A defender’s arm hits the ball carrier across the neck.', options: ['High tackle: penalty, possible card', 'Play on', 'Scrum'], answer: 0, why: 'Contact above the line of the shoulders is dangerous play; a card depends on its seriousness.' },
      { title: 'Holding on', scene: 'After being tackled to the ground, a player keeps hold of the ball as defenders arrive.', options: ['Penalty for not releasing', 'Play on', 'Scrum'], answer: 0, why: 'The tackled player must release the ball immediately.' },
      { title: 'Fumble', scene: 'Catching a high kick, a fullback drops the ball forward and it hits the ground.', options: ['Knock-on: scrum to the opponents', 'Play on', 'Penalty'], answer: 0, why: 'Losing the ball forward off the hands is a knock-on.' },
      { title: 'Grounded', scene: 'A wing dives and presses the ball down on the opponents’ in-goal area.', options: ['Try, 5 points', '3 points', 'Drop-out'], answer: 0, why: 'Grounding the ball in the opponents’ in-goal area is a try.' },
      { title: 'Repeat offender', scene: 'A team keeps killing the ball near its own line, and the same lock commits a deliberate offence again.', options: ['Penalty and yellow card (10 minutes)', 'Free kick only', 'Scrum'], answer: 0, why: 'Repeated or deliberate offences can be sanctioned with a yellow card and a penalty.' },
    ],
  },
];

export const COURSES: Course[] = [
  ...BASE_COURSES.map((c) => {
    const extra = EXTRA[c.sport];
    return extra ? { ...c, lessons: [...c.lessons, ...extra.lessons], quiz: [...c.quiz, ...extra.quiz] } : c;
  }),
  ...NEW_COURSES,
];

export function course(sportId: SportId): Course {
  return COURSES.find((c) => c.sport === sportId) ?? COURSES[0];
}

export const PASS_MARK = 0.8;

/** Questions drawn for one certification exam. */
export const EXAM_SIZE = 12;

/** Return the item with its options in a random order, so the right answer isn't always in the same place. */
export function shuffleOptions<T extends { options: string[]; answer: number }>(item: T, rand: () => number = Math.random): T {
  const order = item.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...item, options: order.map((i) => item.options[i]), answer: order.indexOf(item.answer) };
}
