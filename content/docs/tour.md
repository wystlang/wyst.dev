---
title: Ten-minute language tour
summary: Decode a message, send it to a serial port, and see two mistakes that Wyst catches before the program runs.
---

What does this message say?

```text
4F  4B  21  0A
```

Each pair of hexadecimal digits represents one byte. Our ARM64 program
decodes the pairs and writes the bytes to the serial port of the QEMU
`virt` board. The first three print `OK!` and the last starts a new line.

You can follow all five steps without installing anything. Allow about
two minutes for each. If you have [access to the compiler](/docs/status/#availability),
create a project directory with two subdirectories, `lib` and `drivers`.
Save only the four examples with file names.

## 1. Read the second byte

A Wyst `string` holds bytes. In `"4F"`, byte 0 is the character `'4'`
and byte 1 is `'F'`. This function tries to read byte 1.
**What if the caller passes just `"4"`?**

```wyst fails
fn second(pair: string) -> u8 {
  return load(@pair[1])
}
```

```text
main.wyst:2:21: error: the checker cannot prove that the index is less than the length of `pair`
```

The compiler refuses the function before any caller can run it.
Read the two lines that led to this error.

- `fn` declares a function. The parameter `pair` has type `string`.
  The arrow gives the result type, `u8`, an unsigned 8-bit integer.
- `@pair[1]` gives the address of the second byte. `load` reads the
  byte at that address. A one-byte string has no byte at index 1.

Give the short input a result of its own.

```wyst
fn second(pair: string) -> Option<u8> {
  if len(pair) < 2 {
    return .None
  }
  return .Some(load(@pair[1]))
}
```

[`Option<u8>`](/docs/options/#option) has two possible forms. `.None`
means there is no second byte. `.Some(value)` carries the byte, which
can even be zero.

The `if` makes the [index proof](/docs/index-proofs/#strings) possible.
If the string has fewer than two bytes, the function returns. Every
path that reaches `load` now has at least two bytes. The program runs
the test you wrote. The compiler adds no second bounds check.

## 2. Turn two digits into one byte

The character `'4'` has the value 52 in ASCII. We need the number 4.
Subtracting `'0'`, which has the value 48, gives 4. For `'A'` through
`'F'`, start at 10. Hexadecimal uses base 16, so multiply the first
digit by 16 and add the second.

Save this module as **`lib/hex.wyst`**.

```wyst lib/hex.wyst
fn digit(c: u8) -> Option<u8> {
  if c >= '0' && c <= '9' {
    return .Some(c - '0')
  }

  if c >= 'A' && c <= 'F' {
    return .Some(c - 'A' + 10)
  }

  return .None
}

pub fn decode(pair: string) -> Option<u8> {
  if len(pair) != 2 {
    return .None
  }

  const high = digit(load(@pair[0]))?

  const low = digit(load(@pair[1]))?
  return .Some(high * 16 + low)
}
```

Each `.wyst` file is a [module](/docs/modules/). Other modules can call
`decode` because it has `pub`. Only this module can call `digit`.
The decoder accepts exactly two bytes. Each must be in the range
`'0'` to `'9'` or `'A'` to `'F'`. The `&&` operator requires both
comparisons in a range test to be true.

Follow `decode("4F")` through the two `const` declarations. A local
`const` keeps its value for the rest of its scope.

| Expression | Result |
| --- | --- |
| `digit('4')` | `.Some(4)` |
| `digit('F')` | `.Some(15)` |
| `high * 16 + low` | `79`, the byte for `'O'` |

The [`?` operator](/docs/options/#the-operator) takes the value out of
`.Some`. If `digit` returns `.None`, `decode` immediately returns
`.None` too. For `"4G"`, the first digit succeeds, the second fails,
and the multiplication never runs.

## 3. Send a byte to the serial port

The serial port on this board is a PL011 UART. The CPU talks to it by
reading and writing registers at fixed addresses. Start with `put` at
the end of the file. It uses just two registers.

Save **`drivers/serial.wyst`**.

```wyst drivers/serial.wyst
#[register_map]
struct Pl011 {
  DR:    readwrite u32 at 0x00 { DATA: u8 at 0..=7 }
  FR:    readonly  u32 at 0x18 { BUSY: bool at 3, TXFF: bool at 5 }
  IBRD:  readwrite u32 at 0x24 { DIVINT: u16 at 0..=15 }
  FBRD:  readwrite u32 at 0x28 { DIVFRAC: u6 at 0..=5 }
  LCR_H: readwrite u32 at 0x2c { FEN: bool at 4, WLEN: u2 at 5..=6 }
  CR:    readwrite u32 at 0x30 {
    UARTEN: bool at 0
    TXE:    bool at 8
    RXE:    bool at 9
  }
}

// QEMU puts the UART at this physical address.
#[mmio(0x0900_0000)]
const uart: Pl011

pub fn init() {
  uart.CR.write(UARTEN = false, TXE = false, RXE = false)
  for uart.FR.read().BUSY {}
  uart.LCR_H.write(FEN = false)
  // The 24 MHz clock divided by 13 + 1/64 gives about 115200 baud.
  uart.IBRD.write(DIVINT = 13)
  uart.FBRD.write(DIVFRAC = 1)
  uart.LCR_H.write(FEN = true, WLEN = 3)
  uart.CR.write(UARTEN = true, TXE = true, RXE = false)
}

pub fn put(byte: u8) {
  for uart.FR.read().TXFF {}
  uart.DR.write(DATA = byte)
}
```

`#[register_map]` gives the layout of the device. `#[mmio]` gives
its base address. The offsets in the map are in bytes.

- **Wait for room.** `for uart.FR.read().TXFF {}` reads the flag
  register at `0x0900_0018`. While bit 5 is set, the transmit queue is
  full. The loop has an empty body and reads the register again on
  each test.
- **Send one byte.** `uart.DR.write(DATA = byte)` writes a 32-bit word
  to `0x0900_0000`. The `DATA` field holds the byte in bits 0 through 7.

`init` sets the speed and data format and enables the transmitter.
It runs once before the first call to `put`.

**Could we make room by clearing the flag?** Here is a separate
experiment. The register declaration makes that mistake visible to
the compiler.

```wyst fails
#[register_map]
struct Pl011 {
  FR: readonly u32 at 0x18 { TXFF: bool at 5 }
}

#[mmio(0x0900_0000)]
const uart: Pl011

fn clear() {
  uart.FR.write(TXFF = false)
}
```

```text
main.wyst:10:11: error: register `FR` is readonly
```

Only the device changes this flag. The program must wait for it.
See [Registers and devices](/docs/registers/#reading-and-writing)
for the access rules.

## 4. Run the loop

The program needs a place for its code, its read-only data, and its
stack. Save this [layout file](/docs/layout-files/) as **`tour.layout`**.
The first line tells the CPU where to start. The last line names the
address for the initial stack pointer.

```layout check
entry tour._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0008_0000
section .text:   code   in ram align 16
section .rodata: rodata in ram after .text align 16
symbol __stack_top: u64 = 0x4010_0000
```

Save **`tour.wyst`** next to `tour.layout`. Read `main` first.

```wyst tour.wyst
import drivers.serial
import lib.hex
import runtime.semihost

const message: [4]string = ["4F", "4B", "21", "0A"]

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  main()
}

fn main() -> never {
  serial.init()
  var errors: u8 = 0

  for pair in @message {
    const byte = hex.decode(pair) else {
      serial.put('?')
      errors += 1

      continue
    }

    serial.put(byte)
  }

  semihost.test_exit(errors)
}
```

The imports let `main` call `serial.put` and `hex.decode`. The
compiler supplies `runtime.semihost`. At the end of the loop,
`semihost.test_exit(errors)` stops QEMU and sets its exit status
to the number of errors.

`message` is a [constant table](/docs/constants-and-variables/#constant-tables)
of four strings. `for pair in @message` visits each string in order.
The `var` named `errors` can change on each pass.

- If `decode` returns `.Some`, `byte` gets its value. The last line of
  the loop sends it.
- If `decode` returns `.None`, the `else` block sends a question mark
  and increments `errors`. `continue` starts the next pass. This path
  never uses `byte`.

Now read `_start`. The CPU starts here before it has a stack.
`#[naked]` lets the function run without a stack. The
[checked assembly](/docs/assembly/) takes `__stack_top` in register
`x0` and copies it to the stack pointer `sp`. Then `_start` calls
`main`. The result type `never` tells the compiler that these functions
do not return to their callers.

## 5. Predict the output

The original pairs give `O`, `K`, `!`, and a newline. All four calls
to `decode` succeed. QEMU prints this line and exits with status 0.

```text
OK!
```

**Change `"21"` to `"3F"`, then try `"2G"`.** Both changes print
`OK?`. Which one changes the exit status?

| Third pair | What the loop sends | Exit status |
| --- | --- | --- |
| `"3F"` | The decoded byte `0x3F`, a question mark | 0 |
| `"2G"` | The question mark from the `else` block | 1 |
| `"2"` | A question mark because the pair is too short | 1 |

The output alone cannot tell you why the question mark appeared.
The `Option` lets the caller count errors without giving up any of
the 256 possible byte values.

If you have [built wync and installed QEMU](/docs/installation/), run
these commands in the project directory after each change.

```sh
wync build tour.wyst --layout tour.layout -o tour.elf
qemu-system-aarch64 -machine virt -cpu cortex-a76 -nographic \
  -semihosting-config enable=on,target=native -kernel tour.elf
echo $?
```

## Where to go next

- Follow the same UART setup from [Hello, world!](/docs/hello-world/)
  to the [ARM64 instructions](/docs/code-generation/#an-example).
- Read the [language guide](/docs/modules/) for the rules of each
  language feature.
- See [compiler status](/docs/status/#feature-support) for supported
  features and current limits.
