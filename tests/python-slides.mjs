/** Ten beginner examples as an AI would write them, with everything that is hard to carry through JSON, a browser and a PowerPoint file. */
/** @type {{ title: string; plan: string; code: string; output: string }[]} */
export const EXAMPLES = [
  ["Print a message", "print a greeting", 'print("Hello, world!")\nprint(\'It\\\'s "Python" & <fun>\')', 'Hello, world!\nIt\'s "Python" & <fun>'],
  ["Variables and data types", "store values of four types", 'name = "Ada"\nage = 12\nheight = 1.52\nstudent = True\nprint(name, age, height, student)\nprint(type(age))', "Ada 12 1.52 True\n<class 'int'>"],
  ["Simple calculator", "calculate with two numbers", 'a = 7\nb = 2\nprint("Sum:", a + b)\nprint("Quotient:", a / b)\nprint("Rest:", a % b)\nprint("Power:", a ** b)', "Sum: 9\nQuotient: 3.5\nRest: 1\nPower: 49"],
  ["Even or odd", "decide with if and else", 'number = 7\n\nif number % 2 == 0:\n    print(number, "is even")\nelse:\n    print(number, "is odd")', "7 is odd"],
  ["Count with a for loop", "repeat with range", 'for number in range(1, 4):\n    print("Round", number)\nprint("Done")', "Round 1\nRound 2\nRound 3\nDone"],
  ["Count down with while", "repeat while a condition holds", 'count = 3\nwhile count > 0:\n    print(count)\n    count -= 1  # one less each time\nprint("Go!")', "3\n2\n1\nGo!"],
  ["Work with a list", "loop over a list", 'fruits = ["apple", "banana"]\nfruits.append("cherry")\nfor i, fruit in enumerate(fruits, start=1):\n    print(f"{i}. {fruit}")', "1. apple\n2. banana\n3. cherry"],
  ["Write a function", "define and call a function", 'def area(width, height):\n    """Area of a rectangle."""\n    return width * height\n\nprint(area(3, 4))', "12"],
  ["Look up in a dictionary", "use keys and values", 'ages = {"Ada": 12, "Ben": 13}\nages["Cleo"] = 11\nfor name, age in ages.items():\n    if age >= 12:\n        print(f"{name}:\\t{age}")', "Ada:    12\nBen:    13"],
  ["Count the vowels", "count letters in a text", 'text = "Hello Python"\nvowels = 0\nfor letter in text.lower():\n    if letter in "aeiou":\n        vowels += 1\nprint("Vowels:\\n" + str(vowels))', "Vowels:\n3"],
].map(([title, plan, code, output]) => ({ title, plan, code, output }));

/**
 * @param {number} count
 * @returns {{ title: string; subtitle: string; slides: { title: string; points: string[]; notes: string; plan: string }[] }}
 */
export function plan(count) {
  const middle = EXAMPLES.slice(0, count - 1).map(({ title, plan }) => ({ title, points: [], notes: "", plan }));
  return { title: "10 Simple Python Examples", subtitle: "First steps for beginners", slides: [...middle, { title: "What you learned", points: ["Variables store values", "Loops repeat work", "Functions give code a name"], notes: "Sum up.", plan: "" }] };
}

/**
 * @param {number[]} numbers
 * @returns {{ slides: { number: number; title: string; points: string[]; language: string; code: string[]; output: string[]; notes: string }[] }}
 */
export const details = (numbers) => ({
  slides: numbers.map((number) => {
    const { title, code, output } = EXAMPLES[number - 1] ?? EXAMPLES[0];
    return { number, title, points: ["This example shows one idea in a few lines.", "Python runs the lines from top to bottom.", "Indented lines belong to the line above them."], language: "Python", code: code.split("\n"), output: output.split("\n"), notes: `Run example ${number} together.` };
  }),
});
