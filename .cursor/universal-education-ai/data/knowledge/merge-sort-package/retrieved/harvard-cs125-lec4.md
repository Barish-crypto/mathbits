# Retrieved source

- url: https://people.seas.harvard.edu/~cs125/fall16/lec4.pdf
- final_url: https://people.seas.harvard.edu/~cs125/fall16/lec4.pdf
- title: (pdf)
- retrieved_via: tinyfish_fetch_content
- format: markdown

---

CS125 Lecture 4 Fall 2016
Divide and Conquer
We have seen one general paradigm for ﬁnding algorithms: the greedy approach. We now consider another
general paradigm, known as divide and conquer.
We have already seen an example of divide and conquer algorithms: mergesort. The idea behind mergesort is to
take a list, divide it into two smaller sublists, conquer each sublist by sorting it, and then combine the two solutions
for the subproblems into a single solution. These three basic steps – divide, conquer, and combine – lie behind most
divide and conquer algorithms.
With mergesort, we kept dividing the list into halves until there was just one element left. In general, we may
divide the problem into smaller problems in any convenient fashion. Also, in practice it may not be best to keep
dividing until the instances are completely trivial. Instead, it may be wise to divide until the instances are reasonably
small, and then apply an algorithm that is fast on small instances. For example, with mergesort, it might be best to
divide lists until there are only four elements, and then sort these small lists quickly by insertion sort.
Maximum/minimum
Suppose we wish to ﬁnd the minimum and maximum items in a list of numbers. How many comparisons does
it take?
A natural approach is to try a divide and conquer algorithm. Split the list into two sublists of equal size. (Assume
that the initial list size is a power of two.) Find the maxima and minima of the sublists. Two more comparisons then
sufﬁce to ﬁnd the maximum and minimum of the list.
Hence, if T (n) is the number of comparisons, then T (n) = 2T (n/2) + 2. (The 2 T (n/2) term comes from
conquering the two problems into which we divide the original; the 2 term comes from combining these solutions.)
Also, clearly T (2) = 1. By induction we ﬁnd T (n) = (3n/2)− 2, for n a power of 2.
Median ﬁnding
Here we present a linear time algorithm for ﬁnding the median a list of numbers. Recall that ifx1≤ x2≤ . . .≤ xn,
the median of these numbers is x⌈n/2⌉. In fact we will give a linear time algorithm for the more general selection
4-1

Lecture 4 4-2
problem, where we are given an unsorted array of numbers and a number k, and we must output the kth smallest
number (the median corresponds to k =⌈n/2⌉).
Given an array A[1,2, . . . ,n], one algorithm for selecting the kth smallest element is simply to sort A then return
A[⌈n/2⌉]. This takes Θ(nlog n) time using, say, MergeSort. How could we hope to do better? Well, suppose we
had a black box that gave us the median of an array in linear time (of course we don’t – that’s what we’re trying
to get – but let’s do some wishful thinking!). How could we use such a black box to solve the general selection
problem with k as part of the input? First, we could call the median algorithm to return m, the median of A. We
then compare A[i] to m for i = 1,2, . . . ,n. This partitions the items of A into two arrays B and C. B contains items
less than m, and C contains items greater than or equal to m (we assume item values are distinct, which is without
loss of generality because we can treat the item A[i] as the tuple (A[i], i) and do lexicographic comparison). Thus
|B|,|C|≤⌈ n/2⌉ since m is a median. Now, based on whether k≤| B| or k >|B|, we either need to search for the kth
smallest item recursively in B, or the (k−| B|)th smallest item recursively in C. The running time recurrence is thus
T (n)≤ T (⌈n/2⌉) +Θ(n) (getting m from the black box and comparing m with every element takes Θ(n) time). This
recurrence solves to Θ(n) and we’re done!
Of course we don’t have the above black box. But notice that m doesn’t actually have to be a median to make
the linear time analysis go through. As long as m is a good pivot, in that it partitions A into two arrays B,C each
containing at most cn elements for some c < 1, we would obtain the recurrence T (n)≤ T (cn) + Θ(n), which also
solves to T (n) = Θ(n) for c < 1. So how can we obtain a good such pivot? One way is to be random: simply pick m
as a random element from A. In expectation m will be the median, but also with good probability it will not be near
the very beginning or very end. This randomized approach is known as QuickSelect, but we will not cover it here.
Instead, below we will discuss a linear time algorithm for the selection problem, due to [BFP+73], which is based
on deterministically ﬁnding a good pivot element.
Write A = a1, a2, . . . ,an. First we break these items into groups of size 5 (with potentially the last group having
less than 5 elements ifn is not divisible by 5): (a1, a2, . . . ,a5), (a6, a7, . . . ,a10), . . .. In each group we do InsertionSort
then ﬁnd the median of that group. This gives us a set of group medians m1, m2, . . . ,m⌈n/5⌉. We then recursively
call our median ﬁnding algorithm on this set of size⌈n/5⌉, giving us an element m. Now we claim that m is a good
pivot, in that a constant fraction of the ai are smaller than m, and a constant fraction are bigger. Indeed, how many
elements of A are bigger than m? There are⌊n/5⌋/2≥ n/10− 1 of the mi’s greater than m, since m is their median.
Each of these mi’s are medians of a group of size 5 and thus have two elements in their group larger than even them
(except for potentially the last group which might be smaller). Thus at least 3 (n/10− 2) +1 = 3n/10− 5 elements
of A are greater than m; a similar ﬁgure holds for counting elements of A smaller than m. Thus the running time

Lecture 4 4-3
satisﬁes the recurrence
T (n)≤ T (⌈n/5⌉) +T (7n/10 + 5) +Θ(n)
which can be shown to be Θ(n) (exercise for home!). A slightly easier computation which doesn’t take the “plus
5” and ceiling into account that gives intuition for why this is linear time is the following. Suppose we just had
T (n)≤ T (n/5) + T (7n/10) +C1n. Ignoring the base case and just focusing on the inductive step, we guess that
T (n) = C2n. Then to verify inductively, we want
C2n≤ C2(n/5 + 7n/10) +C1n,
which translates into C2(n− 9n/10)≤ C1n, so we can set C2 = 10C1. The key thing that made this analysis work is
that 1/5 + 7/10 < 1.
Strassen’s algorithm
Divide and conquer algorithms can similarly improve the speed of matrix multiplication. Recall that when
multiplying two matrices, A = ai j and B = b jk, the resulting matrix C = cik is given by
cik = ∑
j
ai jb jk.
In the case of multiplying together two n by n matrices, this gives us an Θ(n3) algorithm; computing each cik takes
Θ(n) time, and there are n2 entries to compute.
Let us again try to divide up the problem. We can break each matrix into four submatrices, each of size n/2 by
n/2. Multiplying the original matrices can be broken down into eight multiplications of the submatrices, with some
additions.

 A B
C D



 E F
G H

 =

 AE + BG AF + BH
CE + DG CF + DH


Letting T (n) be the time to multiply together twon by n matrices by this algorithm, we haveT (n) = 8T (n/2) +
Θ(n2). Unfortunately, this does not improve the running time; it is still Θ(n3).
As in the case of multiplying integers, we have to be a little tricky to speed up matrix multiplication. (Strassen
deserves a great deal of credit for coming up with this trick!) We compute the following seven products:
• P1 = A(F− H)

Lecture 4 4-4
• P2 = (A + B)H
• P3 = (C + D)E
• P4 = D(G− E)
• P5 = (A + D)(E + H)
• P6 = (B− D)(G + H)
• P7 = (A−C)(E + F)
Then we can ﬁnd the appropriate terms of the product by addition:
• AE + BG = P5 + P4− P2 + P6
• AF + BH = P1 + P2
• CE + DG = P3 + P4
• CF + DH = P5 + P1− P3− P7
Now we have T (n) = 7T (n/2) +Θ(n2), which give a running time of T (n) = Θ(nlog7 ).
Faster algorithms requiring more complex splits exist; however, they are generally too slow to be useful in
practice. Strassen’s algorithm, however, can improve the standard matrix multiplication algorithm for reasonably
sized matrices, as we will see in our second programming assignment.
Polynomial Multiplication (Fast Fourier Transform)
In this problem we have two polynomials
A(x) = a0 + a1x + a2x2 + a3x3 + . . .+ an−1xn−1
B(x) = b0 + b1x + b22 + b3x3 + . . .+ bn−1xn−1
We assume n is a power of 2 and that an/2 = an/2+1 = . . .= an−1 = 0, bn/2 = bn/2+1 = . . .= bn−1 = 0. This is
without loss of generality, since if the actual degrees are d then we can round 2(d + 1) up to the nearest power of 2
and let that be n, at most roughly quadrupling the degree (coefﬁcients of xd+1, xd+2, . . . ,xn−1 will just be set to 0).
The goal in this problem is to compute the coefﬁcents of the product polynomial
C(x) = c0 + c1x + c2x2 + . . .+ cn−2xn−1.

Lecture 4 4-5
where
ck =
k
∑
i=0
aibk−i, treating ai, bi as 0 for i≥ n.
Note that by our choice of rounding degrees up to n, the degree of C is less than n (it is at most n− 2 in fact).
The straightforward algorithm is to, for each k = 0,1, . . . ,n− 1, compute the sum above in 2 k + 1 arithmetic
operations. The total number of arithmetic operations is thus ∑n−1k=0(2k + 1) = Θ(n2). Can we do better? We shall,
by making use of the following interpolation theorem!
Theorem 4.1 (Interpolation) A degree-N polynomial is uniquely determined by its evaluation on N + 1 points.
Proof: Suppose P(x) has degree N and for N + 1 distinct points x1, . . . ,xN+1 we know that yi = P(xi). Then we have
the following equation: 
 1 x1 x21 . . . xN11 x2 x22 . . . xN2... ... ... ... ...
1 xN+1 x2N+1 . . . xNN+1


| {z }
V

 p0p1...
pN


| {z }
p
=

 y1y2...
yN+1


| {z }
y
That is, V p = y. Thus, if V were invertible we would be done:p would be uniquely determined asV−1y. Well, is
V invertible? A matrix is invertible if and only if its determinant is non-zero. It turns out this matrixV is well studied
and is known as aV andermonde matrix. The determinant is known to have the closed form∏1≤i< j≤N+1(xi− x j)⁄= 0.
The proof of this determinant equality is by induction on N, using elementary row operations. We leave it as an
exercise (or you can search for a proof online).
Thus we will employ a different strategy! Rather than directly multiply A× B, we will pick n points x1, . . . ,xn
and compute αi = A(xi), βi = B(xi) for each i. Then we can obtain values yi = C(xi) = αi· βi, which by the interpo-
lation theorem uniquely determines C. Given all the αi, βi values, it just takes n multiplications to obtain the yi’s, but
there is of course a catch: computing a degree n− 1 polynomial such as A on n points naively takes Θ(n2) time. We
also have to translate the yi into the coefﬁcients of C. Doing this naively requires computing V−1 then multiplying
V−1y as in the proof of the interpolation theorem, but matrix inversion on an arbitraryn× n matrix itself must clearly
take Ω(n2) time (just writing down the inverse takes this time!), and in fact the best known algorithm for matrix
inversion is as slow as matrix multiplication.
Our approach for getting around this is to not pick the xi arbitrarily, but to pick them to be algorithmically
convenient, so that multiplying by V,V−1 can both be done quickly. In what follows we assume that our computer

Lecture 4 4-6
is capable of doing inﬁnite precision complex arithmetic, so that adding and multiplying compex numbers takes
constant time. Of course this isn’t realistic, but it will simplify our presentation (and it turns out this basic approach
can be carried out in reasonably small precision).
We will pick our n points as 1 , w, w2, . . . ,wn−1 where w = e2πi/n (here i =√−1) is a “primitive nth root of
unity”. While this may seem magical now, we will see soon why this choice is convenient. Also, a recap on
complex numbers: a complex number is of the form a + ib where a, b are real. Such a number can be drawn in the
plane, where a is the x-axis coordinate, and b is the y-axis coordinate. Then we can also represent such a number
in polar coordinates by the radius r =
√
a2 + b2 and angle θ = tan−1(b/a). A random mathematical fact is that
eiθ = cos θ + isin θ, and thus we can write such an a + ib as reiθ. Note that if one draws 1 , w, w2, . . . ,wn−1 in the
plane, we obtain equispaced points on the circle (and note the next power in the series wn = (e2πi/n)n = e2πi =
cos(2π) +isin(2π) = 1 just returns back to the start).
Now, I claim that divide and conquer lets us compute all the evaluations A(1), A(w), . . . ,A(wn−1) in O(nlog n)
time via divide and conquer! This is via an algorithm known as the Fast Fourier Transform (FFT). Let us write
A(x) = (a0 + a2x2 + a4x4 + . . .+ an−2xn−2)| {z }
Aeven(x2)
+ x (a1 + a3x2 + a5x4 + . . .+ an−1xn−2)| {z }
Aodd (x2)
Note the polynomials Aeven, Aodd each have degree n/2−1. Thus evaluating a degree-(n−1) polynomial on n points
reduces to evaluating two degree- (n/2− 1) polynomials on the n points{12, w2, (w2)2, (w3)2, . . . ,(wn−1)2}. Note
however that w2 is just e4πi/n = e2πi/(n/2) an (n/2)th root of unity! Thus, this set of “ n” points is actually only a set
of n/2 points, since (w2)n/2, (w2)n/2+1, . . . ,(w2)n−1 again equals 1, w2, (w2)2, . . . ,(w2)n/2−1. Thus what we have is
that the running time to compute A(x) satisﬁes the recurrence
T (n) = 2T (n/2) +Θ(n).
This is the same recurrence we’ve seen before for MergeSort, and we know it impliesT (n) = Θ(nlog n). Evaluating
B at these points takes the same amount of time.
Ok, great, so we can get the evaluations of C on n points. But how do we translate that into the coefﬁcients of
c? Basically, this amounts to computing V−1y. So what’s V−1?
Lemma 4.2 F or x1, . . . ,xn+1 = 1, w, . . . ,wn−1 for w an nth root of unity, we have that for V the corresponding
V andermonde matrix,(V−1)i, j = 1n· w−i j.

Lecture 4 4-7
Proof: First of all, we should observe that Vi, j = wi j. Deﬁne Z to be the matrix Zi, j = 1n· w−i j. We need to verify
that Z = V−1, i.e. that V Z is the identity matrix, so we should have (V Z)i j being 1 for i = j and 0 otherwise.
(V Z)i j = 1n n−1∑k=0 wikw−k j = 1n n−1∑k=0(wi− j)k
If i = j then this is 1n· n = 1 as desired. If i⁄= j, then we have a geometric series which gives us
1
n· (wi− j)n− 1wi− j− 1 = 1n· (wn)i− j− 1wi− j− 1 = 1n· 1− 1wi− j− 1 = 0
as desired.
Now, recall for a complex numberz = a + ib = reiθ, its complex conjugate ¯z is deﬁned as ¯z = a− ib = re−iθ. Let
us deﬁne for a vector x = (x1, . . . ,xN) of complex numbers its complex conjugate ¯x = ( ¯x1, . . . ,¯xN). Then the above
lemma implies that V−1y = V ¯y (check this as an exercise!). The complex conjugation operator can be applied toy in
linear time, then we can multiply by V in linear time (this is just the FFT again, on a polynomial whose coefﬁcients
are given by ¯y!), then we can apply conjugation to the result again in linear time.
This completes the description and analysis of the FFT.
Applications of the FFT
Integer multiplication. Suppose we have two integers a, b which are each n digits and we want to multiply them.
For example, we might havea = 1254, b = 2047. We can treat an integer as simply a certain polynomial evaluated at
10. For example, deﬁne A(x) = 4 +5x +2x2 + x3 and B(x) = 7 +4x +2x3. Then a· b = c is just (A· B)(10). Thus we
just need to compute C = A· B and evaluate it at the point 10, which we can using O(nlog n) arithmetic operations
via the FFT.
Note that we have not discussed precision at all, which actually should be carefully considered. First, there is the
issue of the precision to which we represent w in the FFT and do our FFT arithmetic, so that our accumulated errors
are sufﬁciently small; we do not analyze that here though it is known that it is possible to do this reasonably (see
[S96]). There is also the issue though that, while the coefﬁcients of A, B are each digits 0–9 and can be concatenated
to form the integers a, b, this is not true for obtaining c from the coefﬁcients of C. This is because if we write
A(x) = a0 + a1x + a2x2 + . . .+ an−1xn−1
and similarly for B, then we have
ck =
k
∑
i=0
aibk−i.

Lecture 4 4-8
That is, the coefﬁcients of c are not in the range 0–9. In fact they can be as big as 9 2· n = 81n. Thus when we
evaluate C(10), we cannot simply concatenate the coefﬁcients ofC to obtain c: we have to deal with the carries. The
key thing to note is that if a number is at most 81n, then writing it base 10 takes at mostD =⌈log10(81n)⌉ = O(log n)
digits. Thus, evaluating C(10) even naively requires O(nD) = O(nlog n) arithmetic operations.
Pattern matching. Suppose we have binary strings P = p0 p1··· pm−1 and T = t0t1··· tn−1 for n≥ m, and the pi,ti
each being 0 or 1. We would like to report all indicesi such that the length-m string starting at positioni in T matches
the smaller string P. That is, T [i, i+1, . . . ,i+m−1] = P. The naive approach would try all possiblen−m+1 starting
positions i and check whether this holds character by character, taking time Θ((n− m + 1)m) = O(nm). It turns out
that that we can achieve O(nlog n) using the FFT!
First we double the lengths ofP, T by the following encoding: for each letter which is 0, we map it to 01, and for
each that is 1 we map it to 10. So for example, to ﬁnd all occurrences of P = 101 in T = 10101, we would actually
search for all occurrences of P′ = 100110 in T′ = 1001100110. Write P′ = a0a1··· a2m−1, T′ = b0b1··· b2n−1. We
now deﬁne the polynomials
A(x) = a2m−1 + a2m−2x + a2m−3x2 + . . .+ a0x2m−1
and
B(x) = b0 + b1x + b2x2 + . . .+ b2n−1x2n−1.
(Note that the coefﬁcients inA are reversed from the order they appear inP′!) Now let us see whatC(x) = A(x)· B(x)
gives us. If i≥ 2m− 1, let us write i = 2m− 1 + j for j≥ 0. Then we have that the coefﬁcient of xi in C(x) is
ci =
2m−1
∑
k=0
a2m−1−kb2m−1−k+ j.
That is, we are taking the dot product of T′[ j, j + 1, . . . ,j + 2m− 1] with P′. Because of our encoding of 0 as 01
and 1 as 10, note that two matching characters in T, P contribute 1 to the dot product, and mismatched characters
contribute 0. Thus the sum above for ci will be exactly m if T [ j/2, j/2 + 1, . . . ,j/2 + m− 1] matches P and will be
strictly less than m otherwise (the division by 2 is since we blew up the lengths of T, P each by a factor of 2). Thus
by simply checking which c2m−1+ j for even j are equal to exactly m, we can read off the locations of occurrences of
P in T . The time is dominated by the FFT, which is O(nlog n).
References
[1] Manuel Blum, Robert W. Floyd, Vaughan R. Pratt, Ronald L. Rivest, Robert Endre Tarjan. Time Bounds for
Selection. J. Comput. Syst. Sci. 7(4): 448-461, 1973.

Lecture 4 4-9
[2] James C. Schatzman. Accuracy of the Discrete Fourier Transform and the Fast Fourier Transform. SIAM J. Sci.
Comput. 17(5), 1150–1166, 1996.