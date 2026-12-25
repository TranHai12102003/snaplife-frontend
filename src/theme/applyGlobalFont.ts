import React, { createContext, useContext } from 'react';
import type { TextInputProps, TextProps } from 'react-native';
import { applyNunitoStyle } from './fonts';

const NunitoTextAncestorContext = createContext(false);

const PATCH_FLAG = '__snaplifeNunitoFontPatched';

type PatchableComponent = React.ComponentType<any> & {
  [PATCH_FLAG]?: boolean;
};

type JsxRuntimeModule = {
  jsx?: (...args: any[]) => any;
  jsxs?: (...args: any[]) => any;
  jsxDEV?: (...args: any[]) => any;
  [PATCH_FLAG]?: boolean;
};

function installGlobalNunitoFont() {
  // IMPORTANT: Use CommonJS require('react-native') directly instead of `import * as RN`
  // because Babel's _interopRequireWildcard clones namespace imports into a separate object.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rnModule = require('react-native') as Record<string, unknown>;

  const OriginalText = rnModule.Text as PatchableComponent | undefined;
  const OriginalTextInput = rnModule.TextInput as PatchableComponent | undefined;

  if (!OriginalText || OriginalText[PATCH_FLAG]) {
    return;
  }

  // Keep reference to unpatched React.createElement to avoid recursion inside wrappers
  const rawCreateElement = React.createElement.bind(React);

  const NunitoText: PatchableComponent = function NunitoText(
    props: TextProps & { ref?: React.Ref<unknown> }
  ) {
    const isNested = useContext(NunitoTextAncestorContext);
    const mappedStyle = applyNunitoStyle(props.style, isNested);
    const element = rawCreateElement(OriginalText, {
      ...props,
      style: mappedStyle,
    });

    if (isNested) {
      return element;
    }
    return rawCreateElement(NunitoTextAncestorContext.Provider, { value: true }, element);
  };
  NunitoText.displayName = 'NunitoText';
  NunitoText[PATCH_FLAG] = true;

  let NunitoTextInput: PatchableComponent | undefined;
  if (OriginalTextInput && !OriginalTextInput[PATCH_FLAG]) {
    NunitoTextInput = function NunitoTextInput(
      props: TextInputProps & { ref?: React.Ref<unknown> }
    ) {
      const mappedStyle = applyNunitoStyle(props.style, false);
      return rawCreateElement(OriginalTextInput, {
        ...props,
        style: mappedStyle,
      });
    };
    Object.assign(NunitoTextInput, OriginalTextInput);
    NunitoTextInput.displayName = 'NunitoTextInput';
    NunitoTextInput[PATCH_FLAG] = true;
  }

  // Layer 1: Patch module.exports of 'react-native' directly (Android / iOS)
  try {
    const textDesc = Object.getOwnPropertyDescriptor(rnModule, 'Text');
    if (textDesc?.configurable !== false) {
      Object.defineProperty(rnModule, 'Text', {
        configurable: true,
        enumerable: true,
        get: () => NunitoText,
      });
    }
  } catch {
    // Fallback handled by Layer 2 below
  }

  if (NunitoTextInput) {
    try {
      const inputDesc = Object.getOwnPropertyDescriptor(rnModule, 'TextInput');
      if (inputDesc?.configurable !== false) {
        Object.defineProperty(rnModule, 'TextInput', {
          configurable: true,
          enumerable: true,
          get: () => NunitoTextInput,
        });
      }
    } catch {
      // Fallback handled by Layer 2 below
    }
  }

  const swapType = (type: unknown) => {
    if (type === OriginalText) return NunitoText;
    if (OriginalTextInput && NunitoTextInput && type === OriginalTextInput) return NunitoTextInput;
    return type;
  };

  // Layer 2: Patch React.createElement & JSX runtimes so even pre-destructured Text /
  // third-party libraries (React Navigation) / react-native-web automatically use Nunito
  const patchJsxModule = (mod: JsxRuntimeModule | null | undefined) => {
    if (!mod || mod[PATCH_FLAG]) return;
    try {
      if (typeof mod.jsx === 'function') {
        const origJsx = mod.jsx;
        mod.jsx = (type: unknown, ...rest: any[]) => origJsx(swapType(type), ...rest);
      }
      if (typeof mod.jsxs === 'function') {
        const origJsxs = mod.jsxs;
        mod.jsxs = (type: unknown, ...rest: any[]) => origJsxs(swapType(type), ...rest);
      }
      if (typeof mod.jsxDEV === 'function') {
        const origJsxDev = mod.jsxDEV;
        mod.jsxDEV = (type: unknown, ...rest: any[]) => origJsxDev(swapType(type), ...rest);
      }
      mod[PATCH_FLAG] = true;
    } catch {
      // Ignore frozen module exports
    }
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    patchJsxModule(require('react/jsx-runtime') as JsxRuntimeModule);
  } catch {
    // Ignore if unavailable
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    patchJsxModule(require('react/jsx-dev-runtime') as JsxRuntimeModule);
  } catch {
    // Ignore if unavailable
  }

  try {
    const reactMod = React as unknown as {
      createElement: (...args: any[]) => any;
      [PATCH_FLAG]?: boolean;
    };
    if (!reactMod[PATCH_FLAG]) {
      reactMod.createElement = (type: unknown, ...rest: any[]) =>
        rawCreateElement(swapType(type) as any, ...rest);
      reactMod[PATCH_FLAG] = true;
    }
  } catch {
    // Ignore frozen React export
  }
}

installGlobalNunitoFont();
