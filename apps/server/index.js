// BoardGamesIO server: one process hosting every game.
import { createPlatformServer } from '@bgio/core-server';
import { scrabble } from '@bgio/scrabble/server';
import { tarot } from '@bgio/tarot/server';
import { naval } from '@bgio/naval/server';
import { p4 } from '@bgio/p4/server';
import { poker } from '@bgio/poker/server';
import { planchettes } from '@bgio/planchettes/server';
import { dutch } from '@bgio/dutch/server';
import { cactus } from '@bgio/cactus/server';
import { mind } from '@bgio/mind/server';
import { blackjack } from '@bgio/blackjack/server';
import { uinio } from '@bgio/uinio/server';
import { dekou } from '@bgio/dekou/server';
import { criminel } from '@bgio/criminel/server';
import { repudio } from '@bgio/repudio/server';
import { presidio } from '@bgio/presidio/server';
import { metropolio } from '@bgio/metropolio/server';

const server = createPlatformServer({ games: [scrabble, tarot, naval, p4, poker, planchettes, dutch, cactus, mind, blackjack, uinio, dekou, criminel, repudio, presidio, metropolio] });
server.preload();
const port = await server.listen(process.env.PORT || 3001);
console.log(`BoardGamesIO server listening on port ${port}`);
