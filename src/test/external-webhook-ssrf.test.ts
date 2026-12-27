import { describe, expect, it } from "vitest";
import {
  isBlockedIpv4Uint32,
  isPrivateOrReservedIp,
  ipv4ToUint32,
  ipv6ToBigInt,
} from "@/lib/external-webhook-delivery";

describe("external webhook destination IP checks", () => {
  it.each([
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "[0:0:0:0:0:ffff:a9fe:a9fe]",
    "fc00::1",
    "fe80::1",
    "64:ff9b::10.0.0.1",
    "64:ff9b:1::a00:1",
    "2002:7f00:1::1",
    "2001::1",
    "::7f00:1",
    "10.0.0.1",
    "192.0.2.1",
  ])("blocks private, reserved, or translated address %s", (address) => {
    expect(isPrivateOrReservedIp(address)).toBe(true);
  });

  it("allows a public IPv6 address", () => {
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
  });

  it("normalizes the IPv4-mapped address tail and catches the IPv4 range", () => {
    const address = ipv6ToBigInt("::ffff:7f00:1");

    expect(address).not.toBeNull();
    expect(isBlockedIpv4Uint32(Number(address! & 0xffff_ffffn))).toBe(true);
    expect(ipv4ToUint32("127.0.0.1")).toBe(0x7f000001);
  });
});
