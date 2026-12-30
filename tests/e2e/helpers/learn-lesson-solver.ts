import { expect, type Page } from '@playwright/test';
import type { LessonStep } from '../../../apps/web/src/app/learn/content/lesson-types';

/** One version of the learner's sentence per lesson: each fixes what its lesson teaches. */
export const SENTENCES: Record<string, string> = {
  '1.1': 'Many people use cars every day, air pollution is very bad.',
  '1.2': 'Many people use cars every day, which makes air pollution very bad.',
  '1.3': 'Heavy reliance on private cars makes air pollution very bad.',
  '1.4': 'Heavy reliance on private cars exacerbates air pollution.',
  '1.5': 'Heavy reliance on private cars tends to exacerbate air pollution.',
  '1.6': 'Heavy reliance on private cars tends to exacerbate air pollution, posing health risks.',
};

const showsSpace = (option: string) => (option.startsWith(' ') ? `␣${option.slice(1)}` : option);

/** Answers one step of a lesson the way a learner who knows it would, and goes on. */
export async function solveStep(page: Page, step: LessonStep, lessonId: string): Promise<void> {
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const main = page.getByRole('main');

  switch (step.kind) {
    case 'bet':
      await page.getByRole('slider').fill(String(step.band));
      await button('Chốt').click();
      await main.getByRole('button', { name: step.notes[0]!.quote }).click();
      await expect(main.getByText(step.notes[0]!.note)).toBeVisible();
      return button('Tiếp tục').click();

    case 'choices':
      for (const [i, question] of step.questions.entries()) {
        const option = showsSpace(question.options[question.answer]!);
        await main.getByRole('button').filter({ hasText: option }).filter({ hasNotText: 'Tiếp tục' }).first().click();
        await expect(main.getByText('Đúng!')).toBeVisible();
        await button(i === step.questions.length - 1 ? 'Tiếp tục' : 'Câu tiếp').click();
      }
      return;

    case 'review':
      for (let i = 0; i < 3; i += 1) {
        // Any answer will do here: a review can be failed without losing anything.
        await main.getByRole('button').first().click();
        await button(i === 2 ? 'Tiếp tục' : 'Câu tiếp').click();
      }
      return;

    case 'columns':
      await page.getByRole('slider').fill('8');
      await button('Xem đường dễ hơn').click();
      return button('Tiếp tục').click();

    case 'duel':
      await main.getByRole('button').filter({ hasText: step.better.text.slice(0, 60) }).click();
      for (const reason of step.reasons.filter(({ isTrue }) => isTrue)) await button(reason.text).click();
      await button('Chốt 3/3').click();
      await expect(main.getByText('Đúng 3/3 lý do.')).toBeVisible();
      return button('Tiếp tục').click();

    case 'redPen':
      if (step.secondsLimit) await button('Bắt đầu').click();
      for (const { text, fault } of step.sentences) if (fault) await button(text).click();
      await expect(main.getByText('Tìm đủ rồi!')).toBeVisible();
      return button('Tiếp tục').click();

    case 'formula':
      await main.getByRole('button', { name: step.parts[0]!.quote }).click();
      await expect(main.getByText(step.parts[0]!.note)).toBeVisible();
      return button('Tiếp tục').click();

    case 'order':
      for (const [i, question] of step.questions.entries()) {
        for (const piece of question.answer) await button(piece).click();
        await button('Kiểm tra').click();
        await expect(main.getByText('Đúng!')).toBeVisible();
        await button(i === step.questions.length - 1 ? 'Tiếp tục' : 'Câu tiếp').click();
      }
      return;

    case 'sentence':
      await page.getByRole('textbox').fill(SENTENCES[lessonId]!);
      await button(step.focus ? 'Kiểm tra' : 'Đưa cho Mèo xem').click();
      return button('Xem kết quả').click();

    case 'selfCheck':
      for (const [i, pass] of step.passes.entries()) {
        await expect(main.getByRole('heading', { name: pass.title })).toBeVisible();
        await button(i === step.passes.length - 1 ? 'Tiếp tục' : 'Lượt tiếp').click();
      }
      return;

    case 'finish':
      await expect(main.getByRole('heading', { name: `Xong Bài ${lessonId}` })).toBeVisible();
  }
}
