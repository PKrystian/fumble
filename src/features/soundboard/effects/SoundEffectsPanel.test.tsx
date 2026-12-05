import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YOUTUBE_ORIGIN } from '../playerApi';
import type { SoundEffect } from '../validation';
import { SoundEffectsPanel } from './SoundEffectsPanel';
import { useEffectVolume } from './volumeStore';

const boom: SoundEffect = { id: 'boom', name: 'Boom', videoId: 'jNQXAC9IVRw', start: 5 };
const rain: SoundEffect = {
  id: 'rain',
  name: 'Rain',
  videoId: 'ewceCUF4qtU',
  start: 0,
  end: 3725,
  loop: true,
};

function renderPanel(effects: SoundEffect[] = [boom, rain]) {
  const props = { onAdd: vi.fn(), onUpdate: vi.fn(), onRemove: vi.fn() };
  const view = render(
    <MemoryRouter>
      <SoundEffectsPanel effects={effects} {...props} />
    </MemoryRouter>,
  );
  return { ...view, ...props };
}
function send(frame: HTMLIFrameElement, event: string, info?: unknown) {
  const id = Number(new URL(frame.src).searchParams.get('widgetid'));
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: JSON.stringify({ event, info, id }),
        source: frame.contentWindow,
        origin: YOUTUBE_ORIGIN,
      }),
    );
  });
}
const clipFrames = () =>
  screen.queryAllByTitle(/^YouTube effect:/) as HTMLIFrameElement[];

beforeEach(() => {
  useEffectVolume.setState({ volume: 0.8 });
});

describe('sound effects panel', () => {
  it('shows an empty state and keeps the stop action disabled', () => {
    renderPanel([]);
    expect(
      screen.getByText(
        'Add a fragment of any YouTube video, such as a thunderclap from 0:05 to 0:12.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop effects' })).toBeDisabled();
  });

  it('plays YouTube fragments in visible players with volume, looping and limits', async () => {
    const user = userEvent.setup();
    const { rerender, onRemove } = renderPanel();
    await user.click(screen.getByRole('button', { name: 'Boom (0:05)' }));
    const [frame] = clipFrames();
    const url = new URL(frame!.src);
    expect(url.pathname).toBe('/embed/jNQXAC9IVRw');
    expect(url.searchParams.get('start')).toBe('5');
    expect(url.searchParams.has('end')).toBe(false);
    const post = vi.spyOn(frame!.contentWindow!, 'postMessage');
    act(() => frame!.dispatchEvent(new Event('load')));
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('listening'),
      YOUTUBE_ORIGIN,
    );
    send(frame!, 'onReady');
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('"setVolume","args":[80]'),
      YOUTUBE_ORIGIN,
    );
    fireEvent.change(screen.getByRole('slider', { name: /Effects volume/ }), {
      target: { value: '50' },
    });
    expect(useEffectVolume.getState().volume).toBe(0.5);
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('"setVolume","args":[50]'),
      YOUTUBE_ORIGIN,
    );
    send(frame!, 'onStateChange', 0);
    expect(clipFrames()).toHaveLength(0);

    const loop = screen.getByRole('button', { name: 'Rain (0:00-1:02:05) (loop)' });
    await user.click(loop);
    expect(loop).toHaveAttribute('aria-pressed', 'true');
    const [looping] = clipFrames();
    expect(new URL(looping!.src).searchParams.get('end')).toBe('3725');
    const loopPost = vi.spyOn(looping!.contentWindow!, 'postMessage');
    send(looping!, 'onStateChange', 0);
    expect(loopPost).toHaveBeenCalledWith(
      expect.stringContaining('"seekTo","args":[0,true]'),
      YOUTUBE_ORIGIN,
    );
    expect(loopPost).toHaveBeenCalledWith(
      expect.stringContaining('playVideo'),
      YOUTUBE_ORIGIN,
    );
    send(looping!, 'onStateChange', 1);
    expect(screen.getByText('Playing')).toBeInTheDocument();
    await user.click(loop);
    expect(clipFrames()).toHaveLength(0);

    for (let index = 0; index < 5; index++)
      await user.click(screen.getByRole('button', { name: 'Boom (0:05)' }));
    expect(clipFrames()).toHaveLength(4);
    await user.click(screen.getAllByRole('button', { name: 'Stop Boom' })[0]!);
    expect(clipFrames()).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Stop effects' }));
    expect(clipFrames()).toHaveLength(0);
    expect(screen.getByText('Effects stopped.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Boom (0:05)' }));
    await user.click(screen.getByRole('button', { name: 'Remove Boom' }));
    expect(onRemove).toHaveBeenCalledWith(boom);
    rerender(
      <MemoryRouter>
        <SoundEffectsPanel
          effects={[rain]}
          onAdd={vi.fn()}
          onUpdate={vi.fn()}
          onRemove={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(clipFrames()).toHaveLength(0);
  });

  it('validates and saves YouTube fragments', async () => {
    const user = userEvent.setup();
    const { onAdd, onUpdate } = renderPanel();
    await user.click(screen.getByRole('button', { name: 'Add YouTube effect' }));
    let dialog = screen.getByRole('dialog', { name: 'Add YouTube effect' });
    const field = (label: string) => within(dialog).getByLabelText(label);
    const submit = () => user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await user.type(
      field('YouTube link'),
      'https://www.youtube.com/playlist?list=PL1234567890',
    );
    await submit();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Enter a link to a single YouTube video.',
    );
    expect(field('YouTube link')).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field('YouTube link'));
    await user.type(field('YouTube link'), 'jNQXAC9IVRw');
    await user.type(field('Start'), '1:99');
    await submit();
    expect(field('Start')).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field('Start'));
    await user.type(field('Start'), '10');
    await user.type(field('End (optional)'), 'soon');
    await submit();
    expect(field('End (optional)')).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field('End (optional)'));
    await user.type(field('End (optional)'), '0:10');
    await submit();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('later than the start');
    await user.clear(field('End (optional)'));
    await submit();
    expect(onAdd).toHaveBeenCalledWith({
      name: 'Untitled effect',
      videoId: 'jNQXAC9IVRw',
      start: 10,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Rain' }));
    dialog = screen.getByRole('dialog', { name: 'Edit Rain' });
    expect(field('End (optional)')).toHaveValue('1:02:05');
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith('rain', {
      name: 'Rain',
      videoId: 'ewceCUF4qtU',
      start: 0,
      end: 3725,
    });
    await user.click(screen.getByRole('button', { name: 'Edit Boom' }));
    dialog = screen.getByRole('dialog', { name: 'Edit Boom' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add YouTube effect' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps only a valid stored volume', async () => {
    localStorage.setItem(
      'fumble-sound-effects',
      JSON.stringify({ state: { volume: 0.3 }, version: 1 }),
    );
    await useEffectVolume.persist.rehydrate();
    expect(useEffectVolume.getState().volume).toBe(0.3);
    localStorage.setItem(
      'fumble-sound-effects',
      JSON.stringify({ state: { volume: 0.4, musicVolume: 0.6 }, version: 1 }),
    );
    await useEffectVolume.persist.rehydrate();
    expect(useEffectVolume.getState()).toMatchObject({ volume: 0.4, musicVolume: 0.6 });
    localStorage.setItem(
      'fumble-sound-effects',
      JSON.stringify({ state: { volume: 7, musicVolume: -1 }, version: 1 }),
    );
    await useEffectVolume.persist.rehydrate();
    expect(useEffectVolume.getState()).toMatchObject({ volume: 0.4, musicVolume: 0.6 });
    useEffectVolume.getState().setMusicVolume(3);
    expect(useEffectVolume.getState().musicVolume).toBe(1);
    useEffectVolume.getState().setVolume(2);
    expect(useEffectVolume.getState().volume).toBe(1);
    useEffectVolume.getState().setVolume(-1);
    expect(useEffectVolume.getState().volume).toBe(0);
  });
});
