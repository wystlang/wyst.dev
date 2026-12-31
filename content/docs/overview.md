---
title: Overview
summary: What Wyst is, what it does differently, and its state now.
---

Wyst is a systems language for ARM64. Its compiler, `wync`, reads Wyst
source and a layout file. It writes an AArch64 ELF executable or a
[raw image](/docs/elf-output/#raw-image).

The [Hello, world!](/docs/hello-world/) example runs on the QEMU `virt`
board. [Vale](/docs/vale/), an operating system written in Wyst, runs on both QEMU
`virt` and a Mac Studio with the M1 Ultra.

## A first look

This module declares the registers of a UART, puts the UART at its
address, and writes one byte:

```wyst
#[register_map]
struct Pl011 {
  DR: readwrite u32 at 0x00 { DATA: u8 at 0..=7 }
  FR: readonly  u32 at 0x18 { TXFF: bool at 5 }
}

#[mmio(0x0900_0000)]
const uart: Pl011

pub fn put(byte: u8) {
  for uart.FR.read().TXFF {}
  uart.DR.write(DATA = byte)
}
```

`uart.FR.read()` is one 32-bit load from address `0x0900_0018`.
`uart.DR.write(DATA = byte)` is one 32-bit store. The compiler refuses a
write to `FR`, because the declaration makes it `readonly`, and it refuses
a `DATA` value that is not a `u8`.

## What is different

- **Hardware is declarations.** Register maps, devices at fixed addresses,
  system registers, and exception vector tables are declarations that
  the compiler checks. See [Registers and devices](/docs/registers/).
- **Indexes are proved.** The compiler proves that each array index is in
  range before the program runs. There is no bounds check at run time and
  no unchecked index. See [Index proofs](/docs/index-proofs/).
- **Assembly is checked.** The compiler checks each A64 instruction
  in an `asm` block against tables from the Arm specification, also
  when a group repeats. Its inputs and outputs have Wyst types. See
  [Assembly](/docs/assembly/).
- **Cost stays visible.** The compiler keeps each call, branch, and device
  or system register access that the source has. It computes operators on
  constants, and it removes only the loads, stores, and temporary values
  that it adds itself. See [Code generation](/docs/code-generation/).
- **No undefined behavior.** Integer arithmetic wraps, and a division by
  0 gives 0, as the A64 instructions do. The compiler proves each shift
  amount less than the width, so no operator fails at run time. [`bitcast`](/docs/addresses/#bitcast) marks each place
  where the program trusts a fact that the compiler cannot prove.
- **No LLVM.** The compiler writes A64 machine words and the ELF file
  itself. Two builds of the same input give byte-identical files.

## State now

Wyst is experimental and has no version number. The compiler is written
in Rust. Its source repository is private.

The needs of Vale guide [the design of Wyst](/docs/goals/#how-wyst-grows).
Some features, such as type parameters, are not implemented now.
[Compiler status](/docs/status/) lists the features and limits of the compiler.

## Next steps

- Take the [ten-minute language tour](/docs/tour/) to decode a message
  and send it to a serial port.
- See how [Hello, world!](/docs/hello-world/#how-it-works) writes each byte.
- Start the [language guide](/docs/modules/) with modules and names.
- If you have access to the compiler repository,
  [install the compiler and QEMU](/docs/installation/).
