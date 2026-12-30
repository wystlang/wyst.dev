---
title: Vale
summary: How a personal operating system uses Wyst to control devices, handle interrupts, and put web pages on the screen.
---

In Vale, the browser is the shell. Each web page has a column on a strip
that scrolls sideways. You can follow a link in a new column and keep
the first page in view. [See the shell in QEMU](/#vale).

The kernel, drivers, network stack, shell, and web engine are written
in Wyst. The same kernel, shell, and engine run on QEMU `virt` and on
a Mac Studio with the M1 Ultra.

## From an address to a page

1. Enter an address in the launcher. The shell opens a column at once.
2. The root domain creates a domain for the page viewer. A domain has
   its own address space. Capabilities give it access to specific resources,
   such as a channel to the shell.
3. The viewer draws the page in a block of memory that it shares with
   the shell. It can tell the shell which parts changed.
4. The shell copies the changed tiles into the next frame. It can update
   other columns while the page loads.

If the viewer stops, the shell keeps the column. Select **Reload** to
start a viewer in a new domain.

## Device registers

On QEMU, the input and network drivers use the same virtio
[register map](/docs/registers/#register-maps). To find which features
a device supports, a driver writes a word number to
`DEVICE_FEATURE_SELECT` and reads the bits from `DEVICE_FEATURE`.

The map declares the first register as `writeonly` and the second as
`readonly`. If the driver writes to the second register by mistake,
the compiler rejects the write.

## Interrupts on two machines

When the kernel acknowledges an interrupt, it gets a
[linear value](/docs/functions/#linear-values). The handler must pass
that value to `complete` before it returns. The compiler rejects a
return that skips this step.

What `complete` does depends on the interrupt controller.

- On QEMU, it writes the interrupt number to the
  [system register](/docs/system-registers/) `ICC_EOIR1_EL1` to end
  the interrupt.
- On the Mac Studio, the Apple interrupt controller needs no such write.
  The function consumes the value without a register access.

The handler follows the same rule on both machines. Only the module
for the controller needs to know how to end the interrupt.

## Current limits

Vale is an experimental system for learning. It supports keyboard and
mouse input and can display text, links, and tables over HTTPS. It does
not yet support scripts, images, audio, video, files, or applications.
The project makes no security claims.

See [how Vale guides the design of Wyst](/docs/goals/#how-wyst-grows).
