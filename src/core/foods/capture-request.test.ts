import { beforeEach, expect, it, vi } from 'vitest';
import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { createRequire } from 'node:module';
import Capture from '../../app/log/capture.web';
import { draftFor } from '../../features/log/draft-store';
import { useFocusedRequest } from '../../features/log/use-focused-request';

const {renderToStaticMarkup} = createRequire(import.meta.url)('react-dom/server') as {
  renderToStaticMarkup: (element: ReturnType<typeof createElement>) => string;
};

const navigation = vi.hoisted(() => ({focus: undefined as undefined | (() => () => void)}));
const capture = vi.hoisted(() => ({
  params: {} as {mealId?: string; from?: string}, replace: vi.fn(), readPhoto: vi.fn(),
  lookup: vi.fn(), setFood: vi.fn(), updateComposer: vi.fn(),
}));
vi.mock('@/data/repos', () => ({mealsRepo: {}, foodsRepo: {bySourceRef: capture.lookup}}));
vi.mock('@/data/ids', () => ({newId: () => 'test-id'}));
vi.mock('@/features/log/created-food-store', () => ({createdFoodStore: {set: capture.setFood}}));
vi.mock('@/features/log/composer-store', () => ({updateComposer: capture.updateComposer}));
vi.mock('@/services/camera.web', () => ({readPhoto: capture.readPhoto}));
vi.mock('@/services/foods', () => ({cacheFood: vi.fn()}));
vi.mock('@/services/api-base', () => ({apiFetchJson: vi.fn()}));
vi.mock('@zxing/browser', () => ({
  BarcodeFormat: {UPC_E: 9},
  BrowserMultiFormatReader: class {
    async decodeFromImageUrl() { return {getBarcodeFormat: () => 1, getText: () => '012345678905'}; }
  },
}));
vi.mock('expo-router', () => ({
  useLocalSearchParams: () => capture.params,
  router: {canGoBack: () => false, replace: capture.replace},
  useFocusEffect: (effect: () => () => void) => { navigation.focus = effect; }}));

beforeEach(() => { navigation.focus = undefined; capture.params = {}; vi.clearAllMocks(); });

it('ignores a late result and its cleanup after leaving and refocusing capture', async () => {
  let requests!: ReturnType<typeof useFocusedRequest>;
  function Probe() {
    requests = useFocusedRequest('capture');
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  const blur = navigation.focus!();
  const effects: string[] = [];
  const onError = vi.fn();
  const old = Promise.withResolvers<void>();
  const current = Promise.withResolvers<void>();
  const run = (wait: Promise<void>, label: string) => requests.run(async signal => {
    await wait;
    if (!signal.aborted) effects.push(label);
  }, onError);
  const stale = run(old.promise, 'stale');
  blur();
  navigation.focus!();
  const fresh = run(current.promise, 'fresh');
  old.resolve();
  await stale;
  await run(Promise.resolve(), 'duplicate');
  current.resolve();
  await fresh;
  expect(effects).toEqual(['fresh']);
  expect(onError).not.toHaveBeenCalled();
});

// Exercise the file input handlers without mounting a camera or accessing a diary.
function openCapture() {
  const uploads: ((event: {target: {files: Blob[]}}) => void)[] = [];
  let close: (() => void) | undefined;
  function findInputs(node: ReactNode) {
    if (!isValidElement<{type?: string; children?: ReactNode; onChange?: typeof uploads[number]; onClick?: () => void}>(node)) return;
    if (node.type === 'input' && node.props.type === 'file' && node.props.onChange) uploads.push(node.props.onChange);
    if (node.type === 'button' && node.props.children === 'Close') close = node.props.onClick;
    Children.forEach(node.props.children, findInputs);
  }
  function Probe() {
    findInputs(Capture());
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  const blur = navigation.focus!();
  return {blur, close: () => close?.(), upload: (index: number) => uploads[index]({target:{files:[new Blob()]}})};
}

it('cancels a pending decode immediately when Close is pressed', async () => {
  const photo = Promise.withResolvers<object>();
  capture.readPhoto.mockReturnValue(photo.promise);
  const camera = openCapture();
  camera.upload(0);
  camera.close();
  expect(capture.replace).toHaveBeenCalledExactlyOnceWith('/log');
  photo.resolve({uri:'fixture'});
  await photo.promise;
  expect(capture.updateComposer).not.toHaveBeenCalled();
  expect(capture.replace).toHaveBeenCalledTimes(1);
});

it('leaves a resumed draft and composer alone when Back interrupts capture', async () => {
  const result = Promise.withResolvers<object>();
  capture.lookup.mockReturnValue(result.promise);
  const scanner = openCapture();
  scanner.upload(1);
  await vi.waitFor(() => expect(capture.lookup).toHaveBeenCalledOnce());
  scanner.blur();
  draftFor().resetDraft({inputText:'resumed fixture'});
  result.resolve({id:'cached-food'});
  await result.promise;
  expect(draftFor().getDraft().inputText).toBe('resumed fixture');
  expect(capture.setFood).not.toHaveBeenCalled();
  const photo = Promise.withResolvers<object>();
  capture.readPhoto.mockReturnValue(photo.promise);
  const camera = openCapture();
  camera.upload(0);
  camera.blur();
  photo.resolve({uri:'fixture'});
  await photo.promise;
  expect(capture.updateComposer).not.toHaveBeenCalled();
  expect(capture.replace).not.toHaveBeenCalled();
});

it('returns a direct capture to its matching edit draft with the new photo', async () => {
  capture.params = {from:'review', mealId:'edit-id'};
  draftFor('edit-id').resetDraft({mealId:'edit-id',name:'unfinished edit'});
  capture.readPhoto.mockResolvedValue({uri:'replacement'});
  openCapture().upload(0);
  await vi.waitFor(() => expect(capture.replace).toHaveBeenCalledWith({
    pathname:'/log/review',params:{mealId:'edit-id',resumePhoto:'1'},
  }));
  expect(draftFor('edit-id').getDraft()).toMatchObject({name:'unfinished edit',photoUri:'replacement'});
});
