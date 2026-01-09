import { EvaluatorResult } from '../types';

export interface AggregateResult {
    scores: Record<string, number>;
    votes: Record<string, number>;
    ranking: string[];
    top2: string[];
    winner: string;
}

export const aggregateVotes = (results: EvaluatorResult[], aliasMap: Record<string, string>): AggregateResult => {
    const validResults = results.filter(r => r.status === 'valid' && r.scores);

    const scores: Record<string, number> = {};
    const votes: Record<string, number> = {};
    const aliases = Object.keys(aliasMap);

    // Initialize
    aliases.forEach(alias => {
        scores[alias] = 0;
        votes[alias] = 0;
    });

    if (validResults.length === 0) {
        return {
            scores,
            votes,
            ranking: [],
            top2: [],
            winner: ''
        };
    }

    // 1. Accumulate Scores & Cast Votes
    validResults.forEach(r => {
        const rScores = r.scores || {};
        let maxScore = -1;
        let bestAlias: string | null = null;
        const ties: string[] = [];

        // Find highest score in this evaluation
        aliases.forEach(alias => {
            const s = rScores[alias] || 0;
            scores[alias] += s; // Accumulate for average later

            if (s > maxScore) {
                maxScore = s;
                ties.length = 0; // Clear ties
                ties.push(alias);
            } else if (s === maxScore) {
                ties.push(alias);
            }
        });

        // Resolve Vote
        if (ties.length === 1) {
            bestAlias = ties[0];
        } else if (ties.length > 1) {
            // If tie, check if 'winner' field breaks it
            if (r.winner && ties.includes(r.winner)) {
                bestAlias = r.winner;
            } else {
                // Determine via random or first? 
                // User said: "Voting Rule (Simple, Deterministic)"
                // If strict tie and no winner field, we accept the first one (alphabetical usually due to iteration order).
                bestAlias = ties[0];
            }
        }

        if (bestAlias) {
            votes[bestAlias] = (votes[bestAlias] || 0) + 1;
        }
    });

    // 2. Average Scores
    aliases.forEach(alias => {
        scores[alias] = Number((scores[alias] / validResults.length).toFixed(2));
    });

    // 3. Determine Winner & Ranking
    // Sort models by: vote count (desc), tie-breaker: average score
    const ranking = [...aliases].sort((a, b) => {
        const voteDiff = votes[b] - votes[a];
        if (voteDiff !== 0) return voteDiff;

        const scoreDiff = scores[b] - scores[a];
        return scoreDiff;
    });

    return {
        scores,
        votes,
        ranking,
        top2: ranking.slice(0, 2),
        winner: ranking[0] || ''
    };
};
