import { describe, expect, it } from 'vitest';
import { formatClipTime, linkStart, MAX_CLIP_SECONDS, parseClipTime } from './time';

describe('clip times', () => {
  it('parses seconds, minutes and hours', () => {
    expect(parseClipTime(' 83 ')).toBe(83);
    expect(parseClipTime('1:23')).toBe(83);
    expect(parseClipTime('1:02:03')).toBe(3723);
    expect(parseClipTime('12:00:00')).toBe(MAX_CLIP_SECONDS);
    for (const value of ['', ' ', '1:60', 'abc', '1:2:3:4', '-5', '1.5', '12:00:01'])
      expect(parseClipTime(value), value).toBeNull();
  });
  it('formats times for labels and inputs', () => {
    expect(formatClipTime(5)).toBe('0:05');
    expect(formatClipTime(83)).toBe('1:23');
    expect(formatClipTime(3723)).toBe('1:02:03');
  });
  it('reads the start time from YouTube links', () => {
    expect(linkStart('https://youtu.be/jNQXAC9IVRw?t=90')).toBe(90);
    expect(linkStart('https://youtu.be/jNQXAC9IVRw?t=90s')).toBe(90);
    expect(linkStart('https://www.youtube.com/watch?v=jNQXAC9IVRw&t=1m5s')).toBe(65);
    expect(linkStart('https://www.youtube.com/embed/jNQXAC9IVRw?start=12')).toBe(12);
    expect(linkStart('https://youtu.be/jNQXAC9IVRw?t=1h')).toBe(3600);
    expect(linkStart('https://youtu.be/jNQXAC9IVRw?t=999999')).toBe(MAX_CLIP_SECONDS);
    expect(linkStart('https://youtu.be/jNQXAC9IVRw?t=13h')).toBe(MAX_CLIP_SECONDS);
    for (const value of [
      'not a link',
      'https://youtu.be/jNQXAC9IVRw',
      'https://youtu.be/jNQXAC9IVRw?t=',
      'https://youtu.be/jNQXAC9IVRw?t=soon',
    ])
      expect(linkStart(value), value).toBeNull();
  });
});
