import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcrypt";
import pg from "pg";

const { Pool } = pg;

const SYSTEM_TEACHER_EMAIL = "system-admin@eduassist.local";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

async function ensureUser(pool, table, { email, name, passwordHash }) {
  const existing = await pool.query(
    `SELECT id FROM "${table}" WHERE email = $1`,
    [email]
  );
  if (existing.rowCount > 0) {
    return existing.rows[0].id;
  }

  const id = crypto.randomUUID();
  await pool.query(
    `INSERT INTO "${table}" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())`,
    [id, email, passwordHash, name]
  );
  return id;
}

async function ensureExam(pool, examDef, teacherId) {
  const existing = await pool.query(
    'SELECT id FROM "Exam" WHERE title = $1 AND "createdById" = $2',
    [examDef.title, teacherId]
  );

  let examId;
  if (existing.rowCount === 0) {
    examId = crypto.randomUUID();
    const dueDate = new Date(Date.now() + examDef.offsetDays * DAY_MS);
    const timeStr = dueDate.toISOString().slice(11, 19);

    await pool.query(
      'INSERT INTO "Exam" (id, title, description, "dueDate", time, duration, status, "createdById", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5::time, $6, $7, $8, NOW(), NOW())',
      [
        examId,
        examDef.title,
        examDef.description,
        dueDate,
        timeStr,
        examDef.duration,
        examDef.status,
        teacherId,
      ]
    );
  } else {
    examId = existing.rows[0].id;
  }

  const questionCountRes = await pool.query(
    'SELECT count(*)::int AS count FROM "Question" WHERE "examId" = $1',
    [examId]
  );

  if (questionCountRes.rows[0].count === 0) {
    for (let index = 0; index < examDef.questions.length; index++) {
      const q = examDef.questions[index];
      await pool.query(
        'INSERT INTO "Question" (id, type, content, options, answer, "order", "examId") VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          crypto.randomUUID(),
          "multiple_choice",
          q.content,
          JSON.stringify(q.options),
          q.answer,
          index + 1,
          examId,
        ]
      );
    }
  }

  return examId;
}

async function ensureEnrollment(
  pool,
  {
    studentId,
    examId,
    examTitle,
    status,
    questions,
    correctIndices = [],
    hoursAgo = 4,
  }
) {
  const existing = await pool.query(
    'SELECT id FROM "EnrolledExam" WHERE "studentId" = $1 AND "examId" = $2',
    [studentId, examId]
  );
  if (existing.rowCount > 0) {
    return existing.rows[0].id;
  }

  const id = crypto.randomUUID();
  const enrolledAt = new Date(Date.now() - (hoursAgo + 24) * HOUR_MS);

  if (status !== "completed") {
    await pool.query(
      'INSERT INTO "EnrolledExam" (id, title, "studentId", "examId", status, "enrolledAt") VALUES ($1, $2, $3, $4, $5, $6)',
      [id, examTitle, studentId, examId, status, enrolledAt]
    );
    return id;
  }

  const correctSet = new Set(correctIndices);
  const answers = {};
  let correctCount = 0;

  for (let index = 0; index < questions.length; index++) {
    const q = questions[index];
    const qOrder = String(index + 1);
    if (correctSet.has(index)) {
      answers[qOrder] = q.answer;
      correctCount++;
    } else {
      const wrongOption =
        q.options.find((opt) => opt !== q.answer) ?? q.options[0];
      answers[qOrder] = wrongOption;
    }
  }

  const total = questions.length || 1;
  const score = Math.round((correctCount / total) * 100);
  const completedAt = new Date(Date.now() - hoursAgo * HOUR_MS);
  const startedAt = new Date(completedAt.getTime() - 18 * 60 * 1000);

  await pool.query(
    'INSERT INTO "EnrolledExam" (id, title, "studentId", "examId", score, "correctCount", answers, status, "enrolledAt", "startedAt", "completedAt") VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11)',
    [
      id,
      examTitle,
      studentId,
      examId,
      score,
      correctCount,
      JSON.stringify(answers),
      "completed",
      enrolledAt,
      startedAt,
      completedAt,
    ]
  );
  return id;
}

function buildExamDefinitions({
  primaryTeacherEmail,
  davidEmail,
  elenaEmail,
}) {
  return [
    {
      teacherEmail: primaryTeacherEmail,
      title: "Sample General Knowledge Exam",
      description: "Introductory sample exam",
      offsetDays: -5,
      duration: 30,
      status: "PUBLISHED",
      questions: [
        {
          content: "What is the capital of France?",
          options: ["Berlin", "Madrid", "Paris", "Rome"],
          answer: "Paris",
        },
        {
          content: "Which data structure uses FIFO ordering?",
          options: ["Stack", "Queue", "Tree", "Graph"],
          answer: "Queue",
        },
        {
          content: "What is 12 x 12?",
          options: ["124", "132", "144", "156"],
          answer: "144",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "Full-Stack Web Development Fundamentals",
      description: "HTTP, REST APIs, Next.js App Router, and browser security",
      offsetDays: -2,
      duration: 30,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which HTTP status code indicates a resource was successfully created?",
          options: ["200 OK", "201 Created", "204 No Content", "301 Moved"],
          answer: "201 Created",
        },
        {
          content:
            "Which directive marks a module as a Client Component in Next.js App Router?",
          options: [
            '"use server"',
            '"use client"',
            '"use browser"',
            '"client only"',
          ],
          answer: '"use client"',
        },
        {
          content:
            "Which HTTP header is commonly set to mitigate clickjacking attacks?",
          options: [
            "X-Frame-Options",
            "Accept-Encoding",
            "Cache-Control",
            "If-None-Match",
          ],
          answer: "X-Frame-Options",
        },
        {
          content:
            "Which cookie attribute prevents JavaScript from reading session tokens via document.cookie?",
          options: ["SameSite", "Secure", "HttpOnly", "Max-Age"],
          answer: "HttpOnly",
        },
        {
          content:
            "What is the primary purpose of Zod in TypeScript API routes?",
          options: [
            "Database connection pooling",
            "Runtime schema validation and type inference",
            "CSS bundle minification",
            "Static HTML prerendering",
          ],
          answer: "Runtime schema validation and type inference",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "Data Structures & Algorithms Assessment",
      description: "Complexity analysis, trees, graphs, and sorting strategies",
      offsetDays: -1,
      duration: 45,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "What is the average time complexity of lookup in a well-distributed hash table?",
          options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
          answer: "O(1)",
        },
        {
          content:
            "Which traversal of a Binary Search Tree visits nodes in sorted ascending order?",
          options: [
            "Pre-order",
            "In-order",
            "Post-order",
            "Breadth-first level order",
          ],
          answer: "In-order",
        },
        {
          content:
            "Which algorithm finds the shortest paths from a single source in a graph with non-negative weights?",
          options: [
            "Kruskal's algorithm",
            "Dijkstra's algorithm",
            "Topological sort",
            "Floyd-Warshall",
          ],
          answer: "Dijkstra's algorithm",
        },
        {
          content:
            "Which sorting algorithm guarantees O(n log n) worst-case time complexity?",
          options: [
            "Insertion sort",
            "Quick sort",
            "Merge sort",
            "Bubble sort",
          ],
          answer: "Merge sort",
        },
        {
          content:
            "Which data structure is best suited for implementing a priority queue?",
          options: [
            "Singly linked list",
            "Binary heap",
            "Circular buffer",
            "Hash set",
          ],
          answer: "Binary heap",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "PostgreSQL & Relational Database Design",
      description: "Normalization, indexing, transactions, and Prisma modeling",
      offsetDays: -3,
      duration: 35,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "What does the 'A' in ACID database transactions stand for?",
          options: [
            "Availability",
            "Atomicity",
            "Authentication",
            "Asynchrony",
          ],
          answer: "Atomicity",
        },
        {
          content:
            "Which SQL clause restricts aggregated groups after GROUP BY?",
          options: ["WHERE", "ORDER BY", "HAVING", "DISTINCT"],
          answer: "HAVING",
        },
        {
          content:
            "What is the most common default index structure created by CREATE INDEX in PostgreSQL?",
          options: ["Hash", "B-tree", "GIN", "BRIN"],
          answer: "B-tree",
        },
        {
          content:
            "Which referential action deletes dependent child rows when the parent row is removed?",
          options: [
            "ON DELETE SET NULL",
            "ON DELETE RESTRICT",
            "ON DELETE CASCADE",
            "ON DELETE NO ACTION",
          ],
          answer: "ON DELETE CASCADE",
        },
        {
          content:
            "Which SQL constraint guarantees no two rows share the same combination of column values?",
          options: ["CHECK", "UNIQUE", "DEFAULT", "FOREIGN KEY"],
          answer: "UNIQUE",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "React & TypeScript Architecture Quiz",
      description: "Hooks, state stores, rendering lifecycles, and type safety",
      offsetDays: 5,
      duration: 25,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which React hook persists a mutable value across renders without triggering re-renders when updated?",
          options: ["useState", "useEffect", "useRef", "useMemo"],
          answer: "useRef",
        },
        {
          content:
            "Which TypeScript utility type makes all properties of T optional?",
          options: ["Required<T>", "Partial<T>", "Readonly<T>", "Pick<T, K>"],
          answer: "Partial<T>",
        },
        {
          content:
            "In Zustand, why should components select individual slices rather than the entire store object?",
          options: [
            "To prevent unrelated state updates from triggering re-renders",
            "Because Zustand cannot hold more than one key",
            "To automatically persist data to PostgreSQL",
            "To bypass React Strict Mode",
          ],
          answer:
            "To prevent unrelated state updates from triggering re-renders",
        },
        {
          content:
            "What does SWR's mutate(key) function trigger when called after a POST/PATCH request?",
          options: [
            "Full browser reload",
            "Cache revalidation for that resource key",
            "Deletion of localStorage entries",
            "Compilation of TypeScript files",
          ],
          answer: "Cache revalidation for that resource key",
        },
        {
          content:
            "Why should array indices generally be avoided as React keys for dynamic lists?",
          options: [
            "TypeScript forbids numeric keys",
            "Reordering or deleting items can mismatch component state",
            "React only accepts UUID strings",
            "Indices cannot be passed to map()",
          ],
          answer:
            "Reordering or deleting items can mismatch component state",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "Cloud Deployment & CI/CD Pipelines",
      description: "Docker multi-stage builds, GitHub Actions, and migrations",
      offsetDays: 10,
      duration: 40,
      status: "DRAFT",
      questions: [
        {
          content:
            "What is the main advantage of a multi-stage Docker build for Node.js apps?",
          options: [
            "It skips installing dependencies",
            "It shrinks the final runtime image by excluding build-only tools",
            "It disables TLS verification",
            "It runs tests inside production traffic",
          ],
          answer:
            "It shrinks the final runtime image by excluding build-only tools",
        },
        {
          content:
            "Which Prisma command applies checked-in migrations in production or CI without generating new ones?",
          options: [
            "prisma migrate dev",
            "prisma migrate deploy",
            "prisma studio",
            "prisma init",
          ],
          answer: "prisma migrate deploy",
        },
        {
          content:
            "In GitHub Actions, which keyword stores sensitive keys like DATABASE_URL securely?",
          options: ["vars", "secrets", "outputs", "matrix"],
          answer: "secrets",
        },
        {
          content:
            "Why should CI pipelines run typecheck and lint before building container images?",
          options: [
            "Fast feedback before expensive build and deployment steps",
            "Docker cannot build TypeScript files",
            "ESLint generates the package-lock.json file",
            "TypeScript replaces unit tests",
          ],
          answer: "Fast feedback before expensive build and deployment steps",
        },
      ],
    },
    {
      teacherEmail: primaryTeacherEmail,
      title: "Midterm: Software Engineering Principles",
      description: "Testing pyramids, clean boundaries, and version control",
      offsetDays: -14,
      duration: 60,
      status: "CLOSED",
      questions: [
        {
          content:
            "Which test layer verifies complete user journeys across UI, API, and database?",
          options: [
            "Unit tests",
            "Static type checks",
            "End-to-end (E2E) tests",
            "Linter rules",
          ],
          answer: "End-to-end (E2E) tests",
        },
        {
          content:
            "What does idempotency mean for a database seed script or API operation?",
          options: [
            "It executes faster each run",
            "Running it multiple times yields the same resulting state without duplicates",
            "It requires zero authentication",
            "It deletes all rows before running",
          ],
          answer:
            "Running it multiple times yields the same resulting state without duplicates",
        },
        {
          content:
            "Why is storing secrets in a committed .env file dangerous?",
          options: [
            "Credentials persist in Git history and can leak to anyone with repo access",
            "Node.js cannot read .env files",
            "Git compresses .env files incorrectly",
            "It breaks ESLint formatting",
          ],
          answer:
            "Credentials persist in Git history and can leak to anyone with repo access",
        },
        {
          content:
            "What is the primary benefit of separating domain validation into reusable schemas?",
          options: [
            "Consistent enforcement across API routes and unit tests",
            "Eliminates the need for PostgreSQL",
            "Doubles bundle size for caching",
            "Removes HTTP error codes",
          ],
          answer: "Consistent enforcement across API routes and unit tests",
        },
      ],
    },
    {
      teacherEmail: davidEmail,
      title: "Operating Systems & Concurrency",
      description: "Processes, threads, deadlocks, and virtual memory",
      offsetDays: -2,
      duration: 40,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which scheduling algorithm can suffer from the convoy effect when a long CPU burst arrives first?",
          options: [
            "Round Robin",
            "First-Come, First-Served (FCFS)",
            "Shortest Remaining Time First",
            "Multilevel Feedback Queue",
          ],
          answer: "First-Come, First-Served (FCFS)",
        },
        {
          content:
            "Which of the following is NOT one of the four Coffman conditions for deadlock?",
          options: [
            "Mutual exclusion",
            "Hold and wait",
            "Circular wait",
            "Preemptive scheduling",
          ],
          answer: "Preemptive scheduling",
        },
        {
          content:
            "What hardware cache speeds up virtual-to-physical memory address translation?",
          options: ["ALU", "TLB (Translation Lookaside Buffer)", "DMA", "IRQ"],
          answer: "TLB (Translation Lookaside Buffer)",
        },
        {
          content:
            "How do threads within the same process typically differ from separate processes?",
          options: [
            "Threads share the same heap and address space while keeping separate stacks",
            "Threads cannot run on multiple CPU cores",
            "Processes share all file descriptors by default without IPC",
            "Threads have no instruction pointer",
          ],
          answer:
            "Threads share the same heap and address space while keeping separate stacks",
        },
        {
          content:
            "Which synchronization primitive allows up to N concurrent holders of a resource?",
          options: [
            "Binary mutex",
            "Counting semaphore",
            "Spinlock",
            "Memory barrier",
          ],
          answer: "Counting semaphore",
        },
      ],
    },
    {
      teacherEmail: davidEmail,
      title: "Computer Networks & Security",
      description: "TCP/IP, TLS handshakes, DNS resolution, and rate limiting",
      offsetDays: -1,
      duration: 30,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which protocol provides reliable, ordered, byte-stream delivery over IP?",
          options: ["UDP", "TCP", "ICMP", "ARP"],
          answer: "TCP",
        },
        {
          content:
            "What is the standard default port for HTTPS traffic?",
          options: ["80", "22", "443", "5432"],
          answer: "443",
        },
        {
          content:
            "Which cryptographic mechanism proves a web server controls its domain during a TLS handshake?",
          options: [
            "X.509 digital certificate signed by a trusted CA",
            "Plaintext session cookie",
            "DNS PTR record",
            "Base64 URL encoding",
          ],
          answer: "X.509 digital certificate signed by a trusted CA",
        },
        {
          content:
            "Why do APIs apply rate limiting on authentication and signup endpoints?",
          options: [
            "To mitigate brute-force credential stuffing and abuse",
            "To increase SQL query latency",
            "To replace HTTPS encryption",
            "To bypass DNS caching",
          ],
          answer: "To mitigate brute-force credential stuffing and abuse",
        },
        {
          content:
            "Which HTTP status code should an API return when a client exceeds rate limits?",
          options: [
            "401 Unauthorized",
            "403 Forbidden",
            "409 Conflict",
            "429 Too Many Requests",
          ],
          answer: "429 Too Many Requests",
        },
      ],
    },
    {
      teacherEmail: elenaEmail,
      title: "Applied Statistics & Probability",
      description: "Distributions, variance, hypothesis testing, and Bayes theorem",
      offsetDays: 7,
      duration: 45,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "If two events A and B are independent with P(A) = 0.4 and P(B) = 0.5, what is P(A and B)?",
          options: ["0.9", "0.2", "0.1", "0.45"],
          answer: "0.2",
        },
        {
          content:
            "Which measure of central tendency is least sensitive to extreme outliers?",
          options: ["Arithmetic mean", "Median", "Range", "Variance"],
          answer: "Median",
        },
        {
          content:
            "In hypothesis testing, what is a p-value less than alpha (e.g. 0.05) typically interpreted as?",
          options: [
            "Evidence to reject the null hypothesis at that significance level",
            "Proof that the sample size is zero",
            "100% certainty the null hypothesis is true",
            "The arithmetic mean of the dataset",
          ],
          answer:
            "Evidence to reject the null hypothesis at that significance level",
        },
        {
          content:
            "What is the standard deviation if a dataset has variance equal to 36?",
          options: ["6", "18", "36", "1296"],
          answer: "6",
        },
      ],
    },
    {
      teacherEmail: SYSTEM_TEACHER_EMAIL,
      title: "JavaScript & ES2025 Readiness Check",
      description: "Open-access diagnostic on closures, promises, and event loops",
      offsetDays: -3,
      duration: 20,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which queue runs before macrotasks (like setTimeout) once the current call stack clears?",
          options: [
            "Microtask queue (Promise callbacks)",
            "Animation frame queue",
            "DOM layout queue",
            "Network socket queue",
          ],
          answer: "Microtask queue (Promise callbacks)",
        },
        {
          content:
            "Which Promise combinator settles as soon as ANY input promise fulfills, ignoring rejections unless all reject?",
          options: [
            "Promise.all",
            "Promise.race",
            "Promise.any",
            "Promise.allSettled",
          ],
          answer: "Promise.any",
        },
        {
          content:
            "What does the nullish coalescing operator (??) check before returning its right-hand side?",
          options: [
            "Any falsy value (0, '', false, null, undefined)",
            "Only null or undefined",
            "Only NaN and false",
            "Empty arrays and objects",
          ],
          answer: "Only null or undefined",
        },
        {
          content:
            "Which JavaScript array method returns a new sorted array without mutating the original array?",
          options: ["sort()", "toSorted()", "reverse()", "splice()"],
          answer: "toSorted()",
        },
        {
          content: "What forms a closure in JavaScript?",
          options: [
            "A function bundled with references to its lexical surrounding state",
            "A try/catch block around an async function",
            "An exported ES module namespace",
            "A frozen object created with Object.freeze",
          ],
          answer:
            "A function bundled with references to its lexical surrounding state",
        },
      ],
    },
    {
      teacherEmail: SYSTEM_TEACHER_EMAIL,
      title: "System Design & Scalability Essentials",
      description: "Open-access assessment on caching, queues, and load balancing",
      offsetDays: -1,
      duration: 30,
      status: "PUBLISHED",
      questions: [
        {
          content:
            "Which caching strategy checks the cache first, queries the database on a miss, and populates the cache?",
          options: [
            "Write-behind",
            "Cache-aside (lazy loading)",
            "Read-only replication",
            "Two-phase commit",
          ],
          answer: "Cache-aside (lazy loading)",
        },
        {
          content:
            "Why do high-traffic architectures place Redis in front of relational databases for rate limiting?",
          options: [
            "Sub-millisecond atomic increments with built-in TTL expiration",
            "Redis replaces ACID foreign key joins",
            "Redis compiles SQL queries faster",
            "It eliminates HTTP cookies",
          ],
          answer:
            "Sub-millisecond atomic increments with built-in TTL expiration",
        },
        {
          content:
            "What is horizontal scaling?",
          options: [
            "Adding more CPU/RAM to a single machine",
            "Adding more server instances behind a load balancer",
            "Compressing JSON responses with gzip",
            "Converting SQL tables to CSV files",
          ],
          answer: "Adding more server instances behind a load balancer",
        },
        {
          content:
            "Which HTTP method is defined as both safe and idempotent in RESTful APIs?",
          options: ["POST", "GET", "PATCH", "CONNECT"],
          answer: "GET",
        },
        {
          content:
            "Why should read-heavy serverless apps reuse a singleton database pool across requests?",
          options: [
            "To avoid exhausting database connection limits under concurrent load",
            "To disable schema migrations",
            "To store client cookies in memory",
            "To bypass TLS handshakes on external APIs",
          ],
          answer:
            "To avoid exhausting database connection limits under concurrent load",
        },
      ],
    },
  ];
}

const STUDY_MATERIALS = [
  {
    title: "Course Syllabus & Exam Guidelines",
    subject: "General",
    type: "PDF",
    fileUrl: "https://example.com/syllabus.pdf",
  },
  {
    title: "Algorithms & Data Structures Reference",
    subject: "Computer Science",
    type: "Link",
    fileUrl: "https://example.com/algorithms-guide",
  },
  {
    title: "Next.js App Router Architecture Guide",
    subject: "Web Development",
    type: "Link",
    fileUrl: "https://nextjs.org/docs/app",
  },
  {
    title: "TypeScript Handbook: Types & Narrowing",
    subject: "Web Development",
    type: "Document",
    fileUrl: "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
  },
  {
    title: "React Rendering & State Synchronization",
    subject: "Web Development",
    type: "Video",
    fileUrl: "https://react.dev/learn/managing-state",
  },
  {
    title: "PostgreSQL Indexing & Query Planning",
    subject: "Databases",
    type: "PDF",
    fileUrl: "https://www.postgresql.org/docs/current/indexes.html",
  },
  {
    title: "Prisma Schema Modeling & Migrations",
    subject: "Databases",
    type: "Document",
    fileUrl: "https://www.prisma.io/docs/orm/prisma-schema",
  },
  {
    title: "MIT OCW: Operating Systems & Concurrency",
    subject: "Computer Science",
    type: "Video",
    fileUrl: "https://pdos.csail.mit.edu/6.828/",
  },
  {
    title: "MDN HTTP Security & Authentication Overview",
    subject: "System Design",
    type: "Link",
    fileUrl: "https://developer.mozilla.org/en-US/docs/Web/Security",
  },
  {
    title: "Distributed Caching & Rate Limiting Patterns",
    subject: "System Design",
    type: "PDF",
    fileUrl: "https://redis.io/docs/latest/develop/",
  },
  {
    title: "Docker Multi-Stage Containers Cheat Sheet",
    subject: "System Design",
    type: "Document",
    fileUrl: "https://docs.docker.com/build/building/multi-stage/",
  },
  {
    title: "Probability Distributions & Hypothesis Testing Notes",
    subject: "Mathematics",
    type: "PDF",
    fileUrl: "https://ocw.mit.edu/courses/18-05-introduction-to-probability-and-statistics-spring-2022/",
  },
];

async function printCounts(pool) {
  const tables = [
    "Admin",
    "Teacher",
    "Student",
    "Exam",
    "Question",
    "EnrolledExam",
    "StudyMaterial",
  ];
  const counts = {};
  for (const table of tables) {
    const res = await pool.query(`SELECT count(*)::int AS c FROM "${table}"`);
    counts[table] = res.rows[0].c;
  }
  console.log("Database table counts:", counts);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run prisma/seed.mjs");
  }

  const pool = new Pool({ connectionString: databaseUrl });

  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL || "admin@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const adminPasswordPlain =
    process.env.SEED_ADMIN_PASSWORD || "change-me-admin";
  const teacherEmail = (
    process.env.SEED_TEACHER_EMAIL || "teacher@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const studentEmail = (
    process.env.SEED_STUDENT_EMAIL || "student@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const defaultPasswordPlain =
    process.env.SEED_DEFAULT_PASSWORD || "password123";

  try {
    const adminHash = await bcrypt.hash(adminPasswordPlain, 12);
    const defaultHash = await bcrypt.hash(defaultPasswordPlain, 12);
    const systemTeacherHash = await bcrypt.hash(
      crypto.randomBytes(48).toString("hex"),
      12
    );

    await ensureUser(pool, "Admin", {
      email: adminEmail,
      name: "System Admin",
      passwordHash: adminHash,
    });

    const davidEmail = "david.chen@eduassist.local";
    const elenaEmail = "elena.vance@eduassist.local";

    const teacherIds = {
      [SYSTEM_TEACHER_EMAIL]: await ensureUser(pool, "Teacher", {
        email: SYSTEM_TEACHER_EMAIL,
        name: "System Administrator",
        passwordHash: systemTeacherHash,
      }),
      [teacherEmail]: await ensureUser(pool, "Teacher", {
        email: teacherEmail,
        name: "Dr. Sarah Mitchell",
        passwordHash: defaultHash,
      }),
      [davidEmail]: await ensureUser(pool, "Teacher", {
        email: davidEmail,
        name: "Prof. David Chen",
        passwordHash: defaultHash,
      }),
      [elenaEmail]: await ensureUser(pool, "Teacher", {
        email: elenaEmail,
        name: "Dr. Elena Vance",
        passwordHash: defaultHash,
      }),
    };

    const studentProfiles = [
      { email: studentEmail, name: "Alex Rivera" },
      { email: "maya.lin@eduassist.local", name: "Maya Lin" },
      { email: "liam.patel@eduassist.local", name: "Liam Patel" },
      { email: "sofia.ramirez@eduassist.local", name: "Sofia Ramirez" },
      { email: "noah.brooks@eduassist.local", name: "Noah Brooks" },
      { email: "aisha.khan@eduassist.local", name: "Aisha Khan" },
    ];

    const studentIds = {};
    for (const profile of studentProfiles) {
      studentIds[profile.email] = await ensureUser(pool, "Student", {
        email: profile.email,
        name: profile.name,
        passwordHash: defaultHash,
      });
    }

    const examDefs = buildExamDefinitions({
      primaryTeacherEmail: teacherEmail,
      davidEmail,
      elenaEmail,
    });

    const examMap = {};
    for (const def of examDefs) {
      const id = await ensureExam(pool, def, teacherIds[def.teacherEmail]);
      examMap[def.title] = { id, def };
    }

    const enrollments = [
      // Primary demo student (Alex Rivera)
      {
        student: studentEmail,
        exam: "Sample General Knowledge Exam",
        status: "approved",
        hoursAgo: 20,
      },
      {
        student: studentEmail,
        exam: "Full-Stack Web Development Fundamentals",
        status: "approved",
        hoursAgo: 12,
      },
      {
        student: studentEmail,
        exam: "React & TypeScript Architecture Quiz",
        status: "approved",
        hoursAgo: 6,
      },
      {
        student: studentEmail,
        exam: "Data Structures & Algorithms Assessment",
        status: "completed",
        correctIndices: [0, 1, 2, 4],
        hoursAgo: 18,
      },
      {
        student: studentEmail,
        exam: "PostgreSQL & Relational Database Design",
        status: "completed",
        correctIndices: [0, 1, 2, 3, 4],
        hoursAgo: 30,
      },
      {
        student: studentEmail,
        exam: "Midterm: Software Engineering Principles",
        status: "completed",
        correctIndices: [0, 1, 3],
        hoursAgo: 96,
      },
      {
        student: studentEmail,
        exam: "Operating Systems & Concurrency",
        status: "pending",
        hoursAgo: 3,
      },

      // Pending access requests on primary teacher's exams
      {
        student: "maya.lin@eduassist.local",
        exam: "Sample General Knowledge Exam",
        status: "pending",
        hoursAgo: 5,
      },
      {
        student: "liam.patel@eduassist.local",
        exam: "Full-Stack Web Development Fundamentals",
        status: "pending",
        hoursAgo: 4,
      },
      {
        student: "sofia.ramirez@eduassist.local",
        exam: "Data Structures & Algorithms Assessment",
        status: "pending",
        hoursAgo: 2,
      },
      {
        student: "noah.brooks@eduassist.local",
        exam: "PostgreSQL & Relational Database Design",
        status: "pending",
        hoursAgo: 1,
      },
      {
        student: "aisha.khan@eduassist.local",
        exam: "React & TypeScript Architecture Quiz",
        status: "pending",
        hoursAgo: 7,
      },

      // Completed attempts by classmates for teacher stats & activity feed
      {
        student: "maya.lin@eduassist.local",
        exam: "Full-Stack Web Development Fundamentals",
        status: "completed",
        correctIndices: [0, 1, 2, 3, 4],
        hoursAgo: 10,
      },
      {
        student: "maya.lin@eduassist.local",
        exam: "Data Structures & Algorithms Assessment",
        status: "completed",
        correctIndices: [0, 2, 4],
        hoursAgo: 16,
      },
      {
        student: "liam.patel@eduassist.local",
        exam: "Sample General Knowledge Exam",
        status: "completed",
        correctIndices: [0, 1, 2],
        hoursAgo: 24,
      },
      {
        student: "liam.patel@eduassist.local",
        exam: "PostgreSQL & Relational Database Design",
        status: "completed",
        correctIndices: [0, 1, 2, 3],
        hoursAgo: 28,
      },
      {
        student: "sofia.ramirez@eduassist.local",
        exam: "Full-Stack Web Development Fundamentals",
        status: "completed",
        correctIndices: [0, 1, 3, 4],
        hoursAgo: 8,
      },
      {
        student: "sofia.ramirez@eduassist.local",
        exam: "Midterm: Software Engineering Principles",
        status: "completed",
        correctIndices: [0, 1, 2, 3],
        hoursAgo: 100,
      },
      {
        student: "noah.brooks@eduassist.local",
        exam: "Data Structures & Algorithms Assessment",
        status: "completed",
        correctIndices: [1, 2, 3, 4],
        hoursAgo: 14,
      },
      {
        student: "aisha.khan@eduassist.local",
        exam: "Sample General Knowledge Exam",
        status: "completed",
        correctIndices: [0, 2],
        hoursAgo: 22,
      },
      {
        student: "aisha.khan@eduassist.local",
        exam: "Operating Systems & Concurrency",
        status: "completed",
        correctIndices: [0, 1, 2, 4],
        hoursAgo: 11,
      },
      {
        student: "liam.patel@eduassist.local",
        exam: "Computer Networks & Security",
        status: "completed",
        correctIndices: [0, 1, 2, 3, 4],
        hoursAgo: 9,
      },

      // Approved & rejected states for exam access management views
      {
        student: "noah.brooks@eduassist.local",
        exam: "Full-Stack Web Development Fundamentals",
        status: "approved",
        hoursAgo: 15,
      },
      {
        student: "maya.lin@eduassist.local",
        exam: "React & TypeScript Architecture Quiz",
        status: "approved",
        hoursAgo: 13,
      },
      {
        student: "noah.brooks@eduassist.local",
        exam: "Operating Systems & Concurrency",
        status: "approved",
        hoursAgo: 19,
      },
      {
        student: "aisha.khan@eduassist.local",
        exam: "PostgreSQL & Relational Database Design",
        status: "rejected",
        hoursAgo: 26,
      },
      {
        student: "sofia.ramirez@eduassist.local",
        exam: "Computer Networks & Security",
        status: "rejected",
        hoursAgo: 21,
      },
    ];

    for (const item of enrollments) {
      const target = examMap[item.exam];
      await ensureEnrollment(pool, {
        studentId: studentIds[item.student],
        examId: target.id,
        examTitle: target.def.title,
        status: item.status,
        questions: target.def.questions,
        correctIndices: item.correctIndices,
        hoursAgo: item.hoursAgo,
      });
    }

    for (const mat of STUDY_MATERIALS) {
      const exists = await pool.query(
        'SELECT id FROM "StudyMaterial" WHERE title = $1',
        [mat.title]
      );
      if (exists.rowCount === 0) {
        await pool.query(
          'INSERT INTO "StudyMaterial" (id, title, subject, type, "fileUrl", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, NOW(), NOW())',
          [crypto.randomUUID(), mat.title, mat.subject, mat.type, mat.fileUrl]
        );
      }
    }

    await printCounts(pool);
    console.log("Seed completed successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
