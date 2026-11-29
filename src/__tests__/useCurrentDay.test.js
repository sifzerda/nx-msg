/* @jest-environment jsdom*/
// src/__tests__/useCurrentDay.test.js

import { jest } from "@jest/globals";
import {
  renderHook,
  act,
  cleanup,
} from "@testing-library/react";

const cancelTask = jest.fn();
const unsubscribeVisibility = jest.fn();

const scheduleBrowserTask = jest.fn(
  () => cancelTask
);

const subscribePageVisibility = jest.fn(
  () => unsubscribeVisibility
);

const getPageVisible = jest.fn(() => true);

jest.doMock("@/hooks/useBrowser", () => ({
  scheduleBrowserTask,
  subscribePageVisibility,
  getPageVisible,
}));

const useCurrentDay =
  require("@/hooks/useCurrentDay").default;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();

  jest.setSystemTime(
    new Date(2026, 10, 29, 12, 0, 0)
  );

  getPageVisible.mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe("useCurrentDay", () => {
  test("returns a Date object for the current day", () => {
    const { result } = renderHook(() =>
      useCurrentDay()
    );

    expect(result.current).toBeInstanceOf(Date);
    expect(result.current.getFullYear()).toBe(2026);
    expect(result.current.getMonth()).toBe(10);
    expect(result.current.getDate()).toBe(29);
  });

  test("preserves the snapshot reference during the same day", () => {
    const { result, rerender } = renderHook(() =>
      useCurrentDay()
    );

    const previous = result.current;

    rerender();

    expect(result.current).toBe(previous);
  });

  test("schedules an update just after local midnight", () => {
    renderHook(() => useCurrentDay());

    const expected = new Date(
      2026,
      10,
      30,
      0,
      0,
      0,
      100
    ).getTime();

    expect(scheduleBrowserTask).toHaveBeenCalledWith(
      expect.any(Function),
      expected
    );
  });

  test("updates the snapshot after midnight", () => {
    const { result } = renderHook(() =>
      useCurrentDay()
    );

    const previous = result.current;

    const callback =
      scheduleBrowserTask.mock.calls[0][0];

    act(() => {
      jest.setSystemTime(
        new Date(2026, 10, 30, 0, 0, 1)
      );

      callback();
    });

    expect(result.current.getDate()).toBe(30);
    expect(result.current).not.toBe(previous);
  });

  test("schedules the following midnight after an update", () => {
    renderHook(() => useCurrentDay());

    const callback =
      scheduleBrowserTask.mock.calls[0][0];

    act(() => {
      jest.setSystemTime(
        new Date(2026, 10, 30, 0, 0, 1)
      );

      callback();
    });

    expect(scheduleBrowserTask).toHaveBeenCalledTimes(2);

    expect(scheduleBrowserTask).toHaveBeenLastCalledWith(
      expect.any(Function),
      new Date(2026, 11, 1, 0, 0, 0, 100).getTime()
    );
  });

  test("shares one scheduler between multiple consumers", () => {
    const first = renderHook(() => useCurrentDay());
    const second = renderHook(() => useCurrentDay());

    expect(scheduleBrowserTask).toHaveBeenCalledTimes(1);

    expect(subscribePageVisibility)
      .toHaveBeenCalledTimes(1);

    expect(first.result.current)
      .toBe(second.result.current);
  });

  test("updates all consumers when the day changes", () => {
    const first = renderHook(() => useCurrentDay());
    const second = renderHook(() => useCurrentDay());

    const callback =
      scheduleBrowserTask.mock.calls[0][0];

    act(() => {
      jest.setSystemTime(
        new Date(2026, 10, 30, 0, 0, 1)
      );

      callback();
    });

    expect(first.result.current.getDate()).toBe(30);

    expect(second.result.current)
      .toBe(first.result.current);
  });

  test("refreshes the date when the page becomes visible", () => {
    const { result } = renderHook(() =>
      useCurrentDay()
    );

    const callback =
      subscribePageVisibility.mock.calls[0][0];

    act(() => {
      jest.setSystemTime(
        new Date(2026, 11, 1, 9, 0, 0)
      );

      callback();
    });

    expect(result.current.getMonth()).toBe(11);
    expect(result.current.getDate()).toBe(1);
  });

  test("does not refresh when the page is hidden", () => {
    const { result } = renderHook(() =>
      useCurrentDay()
    );

    const previous = result.current;

    const callback =
      subscribePageVisibility.mock.calls[0][0];

    getPageVisible.mockReturnValue(false);

    act(() => {
      jest.setSystemTime(
        new Date(2026, 10, 30, 9, 0, 0)
      );

      callback();
    });

    expect(result.current).toBe(previous);
    expect(scheduleBrowserTask).toHaveBeenCalledTimes(1);
  });

  test("keeps subscriptions while another consumer remains", () => {
    const first = renderHook(() => useCurrentDay());
    const second = renderHook(() => useCurrentDay());

    first.unmount();

    expect(cancelTask).not.toHaveBeenCalled();
    expect(unsubscribeVisibility).not.toHaveBeenCalled();

    second.unmount();

    expect(cancelTask).toHaveBeenCalledTimes(1);
    expect(unsubscribeVisibility).toHaveBeenCalledTimes(1);
  });

  test("cleans up when the final consumer unmounts", () => {
    const { unmount } = renderHook(() =>
      useCurrentDay()
    );

    unmount();

    expect(cancelTask).toHaveBeenCalledTimes(1);
    expect(unsubscribeVisibility).toHaveBeenCalledTimes(1);
  });

  test("refreshes a stale snapshot when mounted again", () => {
    const first = renderHook(() => useCurrentDay());

    first.unmount();

    jest.setSystemTime(
      new Date(2026, 11, 2, 12, 0, 0)
    );

    const second = renderHook(() => useCurrentDay());

    expect(second.result.current.getMonth()).toBe(11);
    expect(second.result.current.getDate()).toBe(2);
  });
});