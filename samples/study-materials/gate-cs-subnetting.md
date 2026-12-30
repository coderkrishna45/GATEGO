# IPv4 subnetting for GATE CS

A router receives a packet for **192.168.10.77/27**. Which subnet contains the destination, and which address is its broadcast address?

Try the calculation before opening the [worked solution](#worked-solution).

| Prefix | Last mask octet | Addresses per block | Usable hosts |
| --- | ---: | ---: | ---: |
| /24 | 0 | 256 | 254 |
| /25 | 128 | 128 | 126 |
| /26 | 192 | 64 | 62 |
| /27 | 224 | 32 | 30 |
| /28 | 240 | 16 | 14 |

For an ordinary IPv4 broadcast subnet with prefix length $p$, there are $2^{32-p}$ addresses. The network and broadcast addresses take two slots. Treat /31 point-to-point links and /32 host routes separately.

## Worked solution

The prefix fixes 27 bits, leaving five host bits. The block size is $2^5 = 32$. The last octet 77 falls in the block starting at 64 and ending at 95.

```text
Address     01001101   77
Mask        11100000  224
Bitwise AND 01000000   64
```

- **Network** 192.168.10.64
- **Broadcast** 192.168.10.95
- **Usable range** 192.168.10.65 through 192.168.10.94

> Common mistake — adding 32 to the network address gives the start of the next subnet. Subtract one to get the broadcast address.

## Longest prefix match

Suppose these routes are available.

| Destination prefix | Next hop |
| --- | --- |
| 192.168.10.0/24 | A |
| 192.168.10.64/26 | B |
| 192.168.10.64/27 | C |

1. Which next hop handles 192.168.10.77?
2. What changes for 192.168.10.100?

**Answers** — 77 matches all three prefixes, so the most specific route wins (C). The /27 range ends at 95. The /26 range extends to 127, so 100 goes to B.
