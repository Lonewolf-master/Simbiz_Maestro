import { randomInt } from 'node:crypto'

/**
 * The number-match check shared by the Google second-device check (DEC-0043)
 * and email verification (DEC-0057): the right two-digit number and two
 * different decoys, in random order.
 */
export function challengeNumbers(): { number: number; choices: number[] } {
  const number = randomInt(10, 100)
  const set = new Set<number>([number])
  while (set.size < 3) set.add(randomInt(10, 100))
  const choices = [...set]
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swap = randomInt(0, index + 1)
    ;[choices[index], choices[swap]] = [choices[swap] as number, choices[index] as number]
  }
  return { number, choices }
}
