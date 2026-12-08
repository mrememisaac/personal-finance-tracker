import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import LandingPage from '../LandingPage';

/**
 * Y2: the previous gate read `dist/index.html`, which is an empty `<div id="root"></div>`
 * shell — it reported "0 violations" for a page that renders nothing, so it could never
 * fail. This audits the *rendered* UI and asserts the WCAG A/AA rules axe can evaluate
 * in jsdom (colour-contrast is skipped there: it needs real layout).
 */
describe('LandingPage accessibility', () => {
  it('has no WCAG 2.0 A/AA violations', async () => {
    const { container } = render(<LandingPage />);

    const results = await axe.run(container, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
    });

    const summary = results.violations
      .map(violation => `${violation.id} (${violation.nodes.length}×): ${violation.help}`)
      .join('\n');

    expect(results.violations, summary || 'no violations').toHaveLength(0);
  });
});
