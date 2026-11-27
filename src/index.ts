/**
 * apex-fee-finder — the Apex route fee lookup, framework-free.
 *
 *   import { mountFeeFinder } from 'apex-fee-finder';
 *   import 'apex-fee-finder/style.css';
 *
 *   const finder = mountFeeFinder(el, { apiBase: '/public/distance-fetcher/api' });
 *   finder.setLang('en'); finder.setTheme('dark'); finder.destroy();
 *
 * The package renders the falcon-fees API's answers. The estimate engine and
 * the fee rules live in that (private) service, not here.
 */

export { mountFeeFinder } from './finder.js';
export type { FeeFinder, FeeFinderOptions, FeeFinderSelection, Theme } from './finder.js';
export { ApiError, buildUrl, createApi } from './api.js';
export type { Api, ApiConfig, CallOpts, FetchLike } from './api.js';
export { messages, translator } from './i18n.js';
export type { Lang, MessageOverrides, Messages, Translate, Vars } from './i18n.js';
export { normalize, matches } from './normalize.js';
export type * from './types.js';
