import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import HomeScreen from '../src/app/index';

// These render with real React Native and the real expo-router. Uniwind styles are not compiled.
describe('mobile screens on React Native', () => {
  it('greets on the home screen', async () => {
    await render(<HomeScreen />);

    expect(screen.getByText('Mobile')).toBeOnTheScreen();
    expect(screen.getByText('Expo + Uniwind is ready.')).toBeOnTheScreen();
  });

  it('opens the home screen at the root route without the native header', async () => {
    const router = await renderRouter('./src/app');

    expect(router.getPathname()).toBe('/');
    expect(screen.getByText('Mobile')).toBeOnTheScreen();
    const headers = screen.container.queryAll(
      (instance): boolean => instance.type === 'RNSScreenStackHeaderConfig',
    );
    expect(headers).toHaveLength(1);
    expect(headers.at(0)).toHaveProp('hidden', true);
  });
});
