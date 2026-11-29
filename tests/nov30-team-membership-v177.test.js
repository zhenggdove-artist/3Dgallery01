import test from 'node:test';
import assert from 'node:assert/strict';
import {setCombatTeams,sameCombatTeam} from '../src/shared/temple-rules.js';
test('team membership is snapshot scoped and never suppresses self damage or NPC damage',()=>{const w={},other={};setCombatTeams(w,new Map([['a','one'],['b','one'],['c','two']]));assert.equal(sameCombatTeam(w,'a','b'),true);assert.equal(sameCombatTeam(w,'a','a'),false);assert.equal(sameCombatTeam(w,'a','c'),false);assert.equal(sameCombatTeam(w,null,'a'),false);assert.equal(sameCombatTeam(other,'a','b'),false);setCombatTeams(w,new Map());assert.equal(sameCombatTeam(w,'a','b'),false);});
