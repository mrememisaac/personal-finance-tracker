import React from 'react';
import { render, screen } from '@testing-library/react';
import LandingPage from '../LandingPage';

describe('LandingPage', () => {
    it('renders hero and CTA', () => {
        render(<LandingPage />);
        expect(screen.getByRole('heading', { level: 1, name: /your money, your control/i })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /start for free|get started free/i })[0]).toBeInTheDocument();
    });
});
