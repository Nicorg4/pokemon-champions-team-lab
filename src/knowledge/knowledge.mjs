import { normalizePokemonName, createIdentityLookup } from './identity.mjs';
import { createMoveLookup } from './move-lookup.mjs';
import { createSpeciesLookup } from './species-lookup.mjs';
import { createMechanicLookup, createMoveCoverage } from './mechanic-lookup.mjs';
import { createBuildStats } from './build-stats.mjs';
import { createBuildAudit } from './build-audit.mjs';

// One catalog snapshot per revision; do not mutate the supplied catalogs in place.
// Legacy readiness is not legality. damageMoveMeta remains an injected port.
export function createKnowledge({roster,megaFallbacks,core,capabilities,learnsets,speciesAliases,ambiguousForms,moveCatalog,items,abilities,itemAliases,abilityAliases,moveAliases,ownMoveMeta,damageMoveMeta,baseOverrides,previewNames,natureEffects}){
  const normalize=normalizePokemonName;
  const identity=createIdentityLookup({roster,megaFallbacks});
  const moveKnowledge=createMoveLookup(moveCatalog,normalize);
  const speciesLookup=createSpeciesLookup({core,capabilities,learnsets,aliases:speciesAliases,normalize,findPokemon:identity.findPokemonByName,canonicalId:identity.canonicalOpponentId,ambiguousForms});
  const mechanics=createMechanicLookup({items,abilities,itemAliases,abilityAliases,moveAliases,moveCatalog,moveKnowledge,normalize});
  const coverage=createMoveCoverage({moveKnowledge,ownMoveMeta,damageMoveMeta,normalize});
  const calculateOwnBattleStats=createBuildStats({normalize,species:speciesLookup.species,baseOverrides});
  const audit=createBuildAudit({...identity,...mechanics,...coverage,speciesKnowledgeFor:speciesLookup.species,legalMovesForSpecies:speciesLookup.legalMoves,CHAMPIONS_PREVIEW_NAMES:previewNames,NATURE_EFFECTS:natureEffects,normalizePokemonName:normalize,moveKnowledge});
  return {...identity,...mechanics,...coverage,...audit,normalizePokemonName:normalize,moveKnowledge,speciesKnowledgeFor:speciesLookup.species,speciesKnowledgeKeys:speciesLookup.keys,legalMovesForSpecies:speciesLookup.legalMoves,calculateOwnBattleStats};
}
