import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isOverviewFreeOfSpecificFigures,
  overviewContainsSpecificFigures,
} from './ielts-writing-overview-figure-lint';

describe('overview figure lint', () => {
  it('flags percentages, hedge+digit, digit stages, and million quantities', () => {
    assert.equal(overviewContainsSpecificFigures('Overall, concerts took around 54% of attendance.'), true);
    assert.equal(overviewContainsSpecificFigures('Festivals accounted for just over 20 of the share.'), true);
    assert.equal(overviewContainsSpecificFigures('The process has 5 stages from start to finish.'), true);
    assert.equal(overviewContainsSpecificFigures('Exports rose by 3 million tonnes.'), true);
    assert.equal(overviewContainsSpecificFigures('Spending peaked at $40 in the final year.'), true);
    assert.equal(overviewContainsSpecificFigures('Housing was 38 per cent of the total.'), true);
  });

  it('allows qualitative wording, word-number stages, years, and age bands', () => {
    assert.equal(overviewContainsSpecificFigures('Housing remained the largest share. Entertainment was far smaller.'), false);
    assert.equal(overviewContainsSpecificFigures('The process has six stages from start to finish.'), false);
    assert.equal(overviewContainsSpecificFigures('The largest share stayed dominant from 1990 to 2010.'), false);
    assert.equal(overviewContainsSpecificFigures('The 15-24 group was the most notable, while 65+ stayed smallest.'), false);
    assert.equal(overviewContainsSpecificFigures('Over the period the largest share stayed far higher.'), false);
  });

  it('reads overview sections by id or role', () => {
    assert.equal(
      isOverviewFreeOfSpecificFigures([
        { id: 'overview', content: 'The largest category stayed far ahead of the rest.' },
      ]),
      true,
    );
    assert.equal(
      isOverviewFreeOfSpecificFigures([
        { role: 'overview', content: 'Concerts took around 54% of the total.' },
      ]),
      false,
    );
  });
});
