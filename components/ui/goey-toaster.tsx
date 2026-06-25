"use client";

import {
  GooeyToaster as BaseGooeyToaster,
  gooeyToast,
  type GooeyPromiseData,
  type GooeyToasterProps,
  type GooeyToastOptions,
} from "goey-toast";

const moemaToastDefaults = {
  fillColor: "#fffdf9",
  borderColor: "rgba(17, 17, 17, 0.12)",
  borderWidth: 1,
  preset: "smooth",
  spring: false,
  bounce: 0.08,
  showTimestamp: false,
  timing: {
    displayDuration: 4200,
  },
} satisfies GooeyToastOptions;

function withMoemaDefaults(options?: GooeyToastOptions): GooeyToastOptions {
  return {
    ...moemaToastDefaults,
    ...options,
    timing: {
      ...moemaToastDefaults.timing,
      ...options?.timing,
    },
  };
}

function withMoemaPromiseDefaults<T>(data: GooeyPromiseData<T>): GooeyPromiseData<T> {
  return {
    ...moemaToastDefaults,
    ...data,
    timing: {
      ...moemaToastDefaults.timing,
      ...data.timing,
    },
  };
}

export const toast = Object.assign(
  (title: string, options?: GooeyToastOptions) =>
    gooeyToast(title, withMoemaDefaults(options)),
  {
    success: (title: string, options?: GooeyToastOptions) =>
      gooeyToast.success(title, withMoemaDefaults(options)),
    error: (title: string, options?: GooeyToastOptions) =>
      gooeyToast.error(title, withMoemaDefaults(options)),
    warning: (title: string, options?: GooeyToastOptions) =>
      gooeyToast.warning(title, withMoemaDefaults(options)),
    info: (title: string, options?: GooeyToastOptions) =>
      gooeyToast.info(title, withMoemaDefaults(options)),
    promise: <T,>(promise: Promise<T>, data: GooeyPromiseData<T>) =>
      gooeyToast.promise(promise, withMoemaPromiseDefaults(data)),
    dismiss: gooeyToast.dismiss,
    update: gooeyToast.update,
  },
);

export function GooeyToaster(props: GooeyToasterProps) {
  return <BaseGooeyToaster {...props} />;
}
