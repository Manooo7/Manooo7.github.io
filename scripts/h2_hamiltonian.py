"""The hydrogen molecule on 4 qubits, computed from scratch: the source of H2_TERMS in src/lib/vqe.js.

H2 at a bond length of 0.735 Å in the STO-3G basis. The script
  1. computes the one- and two-electron integrals over the two atomic 1s orbitals (contracted Gaussians),
  2. forms the bonding (σg) and antibonding (σu) molecular orbitals, which symmetry fixes in a minimal basis,
  3. builds the second-quantised Hamiltonian on 4 spin-orbitals (q0 = σg↑, q1 = σg↓, q2 = σu↑, q3 = σu↓),
  4. applies the Jordan–Wigner mapping (qubit 0 is the leftmost letter, |1⟩ = occupied) and
  5. reads off the Pauli coefficients, the basis-state energies and the lowest eigenvalue.

Run:  python scripts/h2_hamiltonian.py      (needs numpy and scipy)
Expected: 15 terms, lowest eigenvalue −1.857275 Ha, Hartree–Fock |1100⟩ −1.836968 Ha, 1/R = 0.719969 Ha.
"""
import numpy as np, itertools
from scipy.special import erf
R = 0.735 / 0.529177210903  # bohr
A = np.array([0, 0, 0.0]); B = np.array([0, 0, R])
al = np.array([3.42525091, 0.62391373, 0.16885540]); d = np.array([0.15432897, 0.53532814, 0.44463454])
d = d * (2 * al / np.pi) ** 0.75
def F0(t): return 1.0 if t < 1e-12 else 0.5 * np.sqrt(np.pi / t) * erf(np.sqrt(t))
cent = [A, B]
def S(a, b, Ra, Rb): p = a + b; return (np.pi / p) ** 1.5 * np.exp(-a * b / p * np.sum((Ra - Rb) ** 2))
def T(a, b, Ra, Rb): p = a + b; r2 = np.sum((Ra - Rb) ** 2); return a * b / p * (3 - 2 * a * b / p * r2) * (np.pi / p) ** 1.5 * np.exp(-a * b / p * r2)
def V(a, b, Ra, Rb, Rc): p = a + b; P = (a * Ra + b * Rb) / p; return -2 * np.pi / p * np.exp(-a * b / p * np.sum((Ra - Rb) ** 2)) * F0(p * np.sum((P - Rc) ** 2))
def G(a, b, c, e, Ra, Rb, Rc, Rd):
    p = a + b; q = c + e; P = (a * Ra + b * Rb) / p; Q = (c * Rc + e * Rd) / q
    return 2 * np.pi ** 2.5 / (p * q * np.sqrt(p + q)) * np.exp(-a * b / p * np.sum((Ra - Rb) ** 2) - c * e / q * np.sum((Rc - Rd) ** 2)) * F0(p * q / (p + q) * np.sum((P - Q) ** 2))
def contract1(f, i, j, *extra):
    return sum(d[k] * d[l] * f(al[k], al[l], cent[i], cent[j], *extra) for k in range(3) for l in range(3))
Sm = np.array([[contract1(S, i, j) for j in range(2)] for i in range(2)])
Hc = np.array([[contract1(T, i, j) + contract1(V, i, j, A) + contract1(V, i, j, B) for j in range(2)] for i in range(2)])
eri = np.zeros((2, 2, 2, 2))
for i, j, k, l in itertools.product(range(2), repeat=4):
    eri[i, j, k, l] = sum(d[a] * d[b] * d[c] * d[e] * G(al[a], al[b], al[c], al[e], cent[i], cent[j], cent[k], cent[l]) for a in range(3) for b in range(3) for c in range(3) for e in range(3))
s = Sm[0, 1]
C = np.array([[1, 1], [1, -1]]) / np.sqrt(np.array([2 * (1 + s), 2 * (1 - s)]))  # columns: sigma_g, sigma_u
h = C.T @ Hc @ C
g = np.einsum('pi,qj,rk,sl,pqrs->ijkl', C, C, C, C, eri)  # chemist (ij|kl)
print('S12', s, 'h', np.diag(h), 'J11 J22 J12 K12', g[0,0,0,0], g[1,1,1,1], g[0,0,1,1], g[0,1,0,1])
# spin orbitals: 0 g-up, 1 g-down, 2 u-up, 3 u-down
sp = lambda p: p // 2
n = 4
def hsp(p, q): return h[sp(p), sp(q)] if p % 2 == q % 2 else 0.0
def gsp(p, q, r, s_):  # (pq|rs) chemist
    return g[sp(p), sp(q), sp(r), sp(s_)] if (p % 2 == q % 2 and r % 2 == s_ % 2) else 0.0
I2 = np.eye(2); X = np.array([[0, 1], [1, 0]]); Y = np.array([[0, -1j], [1j, 0]]); Z = np.diag([1, -1]); lo = np.array([[0, 1], [0, 0]])  # annihilate |1>->|0>
def kron(*ms):
    out = np.array([[1.0 + 0j]])
    for m in ms: out = np.kron(out, m)
    return out
def a(p):  # JW, qubit 0 leftmost; |1> occupied
    ms = [Z] * p + [lo] + [I2] * (n - p - 1)
    return kron(*ms)
ad = [a(p).conj().T for p in range(n)]; an = [a(p) for p in range(n)]
H = np.zeros((16, 16), complex)
for p, q in itertools.product(range(n), repeat=2): H += hsp(p, q) * ad[p] @ an[q]
for p, q, r, s_ in itertools.product(range(n), repeat=4):
    H += 0.5 * gsp(p, r, q, s_) * ad[p] @ ad[q] @ an[s_] @ an[r]  # (pr|qs) a+p a+q a s a r
P = {'I': I2, 'X': X, 'Y': Y, 'Z': Z}
terms = []
for lab in itertools.product('IXYZ', repeat=4):
    c = np.trace(kron(*[P[x] for x in lab]) @ H).real / 16
    if abs(c) > 1e-10: terms.append((''.join(lab), c))
for t in terms: print(f"{t[0]} {t[1]: .8f}")
print('n terms', len(terms))
ev = np.linalg.eigvalsh(H); print('lowest', ev[:4])
hf = np.zeros(16); hf[0b1100] = 1; print('HF', hf @ H.real @ hf, 'Vnn', 1 / R)
num = sum(ad[p] @ an[p] for p in range(n)); w, v = np.linalg.eigh(H); # the ground state has exactly two electrons
print('ground N', (v[:, 0].conj() @ num @ v[:, 0]).real)


for b in ['1100', '0011', '1010', '0101', '1001', '0110', '1000', '0100', '0000', '1110', '1111']:
    k = int(b, 2)
    print('E|' + b + '>', round(H[k, k].real, 6))
