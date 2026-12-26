import { AnthropicBlack } from '@repo/ui/components/svgs/anthropicBlack';
import { AnthropicBlackWordmark } from '@repo/ui/components/svgs/anthropicBlackWordmark';
import { AnthropicWhite } from '@repo/ui/components/svgs/anthropicWhite';
import { AnthropicWhiteWordmark } from '@repo/ui/components/svgs/anthropicWhiteWordmark';
import { ClaudeAiIcon } from '@repo/ui/components/svgs/claudeAiIcon';
import { ClaudeAiWordmarkIconDark } from '@repo/ui/components/svgs/claudeAiWordmarkIconDark';
import { ClaudeAiWordmarkIconLight } from '@repo/ui/components/svgs/claudeAiWordmarkIconLight';
import { Discord } from '@repo/ui/components/svgs/discord';
import { Drive } from '@repo/ui/components/svgs/drive';
import { Dropbox } from '@repo/ui/components/svgs/dropbox';
import { DropboxWordmark } from '@repo/ui/components/svgs/dropboxWordmark';
import { DropboxWordmarkDark } from '@repo/ui/components/svgs/dropboxWordmarkDark';
import { Gemini } from '@repo/ui/components/svgs/gemini';
import { GeminiWordmark } from '@repo/ui/components/svgs/geminiWordmark';
import { GithubDark } from '@repo/ui/components/svgs/githubDark';
import { GithubLight } from '@repo/ui/components/svgs/githubLight';
import { GithubWordmarkDark } from '@repo/ui/components/svgs/githubWordmarkDark';
import { GithubWordmarkLight } from '@repo/ui/components/svgs/githubWordmarkLight';
import { Loom } from '@repo/ui/components/svgs/loom';
import { Openai } from '@repo/ui/components/svgs/openai';
import { OpenaiDark } from '@repo/ui/components/svgs/openaiDark';
import { OpenaiWordmarkDark } from '@repo/ui/components/svgs/openaiWordmarkDark';
import { OpenaiWordmarkLight } from '@repo/ui/components/svgs/openaiWordmarkLight';
import { Redis } from '@repo/ui/components/svgs/redis';
import { Slack } from '@repo/ui/components/svgs/slack';
import { SlackWordmark } from '@repo/ui/components/svgs/slackWordmark';
import { Stripe } from '@repo/ui/components/svgs/stripe';
import { StripeWordmark } from '@repo/ui/components/svgs/stripeWordmark';
import { Supabase } from '@repo/ui/components/svgs/supabase';
import { SupabaseWordmarkDark } from '@repo/ui/components/svgs/supabaseWordmarkDark';
import { SupabaseWordmarkLight } from '@repo/ui/components/svgs/supabaseWordmarkLight';
import { Zoom } from '@repo/ui/components/svgs/zoom';
import { render, screen } from '@testing-library/react';
import type { ComponentType, SVGProps } from 'react';

const LOGOS: [string, ComponentType<SVGProps<SVGSVGElement>>][] = [
  ['AnthropicBlack', AnthropicBlack],
  ['AnthropicBlackWordmark', AnthropicBlackWordmark],
  ['AnthropicWhite', AnthropicWhite],
  ['AnthropicWhiteWordmark', AnthropicWhiteWordmark],
  ['ClaudeAiIcon', ClaudeAiIcon],
  ['ClaudeAiWordmarkIconDark', ClaudeAiWordmarkIconDark],
  ['ClaudeAiWordmarkIconLight', ClaudeAiWordmarkIconLight],
  ['Discord', Discord],
  ['Drive', Drive],
  ['Dropbox', Dropbox],
  ['DropboxWordmark', DropboxWordmark],
  ['DropboxWordmarkDark', DropboxWordmarkDark],
  ['Gemini', Gemini],
  ['GeminiWordmark', GeminiWordmark],
  ['GithubDark', GithubDark],
  ['GithubLight', GithubLight],
  ['GithubWordmarkDark', GithubWordmarkDark],
  ['GithubWordmarkLight', GithubWordmarkLight],
  ['Loom', Loom],
  ['Openai', Openai],
  ['OpenaiDark', OpenaiDark],
  ['OpenaiWordmarkDark', OpenaiWordmarkDark],
  ['OpenaiWordmarkLight', OpenaiWordmarkLight],
  ['Redis', Redis],
  ['Slack', Slack],
  ['SlackWordmark', SlackWordmark],
  ['Stripe', Stripe],
  ['StripeWordmark', StripeWordmark],
  ['Supabase', Supabase],
  ['SupabaseWordmarkDark', SupabaseWordmarkDark],
  ['SupabaseWordmarkLight', SupabaseWordmarkLight],
  ['Zoom', Zoom],
];

describe('logo components', () => {
  it.each(LOGOS)('%s draws a scalable svg and forwards props', (name, Logo) => {
    render(<Logo role="img" aria-label={name} className="size-6" data-testid="logo" />);
    const svg = screen.getByRole('img', { name });

    expect(svg.tagName).toBe('svg');
    expect(svg).toHaveClass('size-6');
    expect(svg).toHaveAttribute('viewBox');
    expect(svg.querySelectorAll('path, rect, circle, ellipse, polygon').length).toBeGreaterThan(0);
  });

  it('resolves every url(#id) reference within each logo', () => {
    for (const [name, Logo] of LOGOS) {
      const { container, unmount } = render(<Logo />);
      const ids = new Set(Array.from(container.querySelectorAll('[id]'), (node) => node.id));
      const references = Array.from(
        container.innerHTML.matchAll(/url\((?:&quot;)?#([^)&"]+)/g),
        (match) => match.at(1),
      );
      for (const reference of references) expect(ids, `${name} #${reference}`).toContain(reference);
      unmount();
    }
  });

  it('keeps ids distinct between different logos shown together', () => {
    const { container } = render(
      <>
        {LOGOS.map(([name, Logo]) => (
          <Logo key={name} />
        ))}
      </>,
    );
    const ids = Array.from(container.querySelectorAll('[id]'), (node) => node.id);
    const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

    expect(duplicates).toEqual([]);
  });
});
