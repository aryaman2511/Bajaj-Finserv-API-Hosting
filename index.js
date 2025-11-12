•	Circuit breaker:
5) pom.xml (essential bits)
Use the generated pom and ensure dependencies for resilience4j. Minimal pom content (only dependency parts shown):
<!-- include inside <dependencies> in your generated pom.xml -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
</dependency>

<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>

<!-- Resilience4j spring-boot starter -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-spring-boot3</artifactId> <!-- or -spring-boot2 depending on Boot -->
  <version>2.0.0</version> <!-- pick a version compatible with your Spring Boot -->
</dependency>

<!-- Optional: if using annotations -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-circuitbreaker</artifactId>
</dependency>

7) Main app: CbDemoApplication.java
package com.example.cb;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CbDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(CbDemoApplication.class, args);
    }
}
Simple Spring Boot entry point.
ExternalCourseService.java
package com.example.cb.service;

import com.example.cb.model.Course;
import java.time.Duration;
import java.util.List;
import java.util.Random;
import org.springframework.stereotype.Service;

@Service
public class ExternalCourseService {

    private final Random rnd = new Random();

    // Simulate a downstream call that fails randomly
    public List<Course> getCoursesFromRemote() {
        int r = rnd.nextInt(10);
        // Simulate slowness
        if (r < 3) {
            // 30% chance: throw exception (simulate failure)
            throw new RuntimeException("Downstream service error");
        } else if (r < 6) {
            // 30% chance: slow response (simulate timeout scenario)
            try { Thread.sleep(3000); } catch (InterruptedException ignored) {}
        }
        // otherwise success
        return List.of(new Course("C1","Math"), new Course("C2","Physics"));
    }
}
StudentService.java — where Circuit Breaker is used
package com.example.cb.service;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.repository.InMemoryStudentRepo;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class StudentService {
    private final InMemoryStudentRepo repo;
    private final ExternalCourseService extService;

    public StudentService(InMemoryStudentRepo repo, ExternalCourseService extService){
        this.repo = repo;
        this.extService = extService;
    }

    // Regular repository call:
    public Student getStudent(String id) {
        return repo.findById(id).orElse(null);
    }

    // This method calls an unstable downstream; attach a Circuit Breaker.
    // name = "externalCourseService" must match application.yml instance name.
    @CircuitBreaker(name = "externalCourseService", fallbackMethod = "coursesFallback")
    public List<Course> getCourses() {
        return extService.getCoursesFromRemote();
    }

    // Fallback signature must match original method's return type and accept the same args plus Throwable
    public List<Course> coursesFallback(Throwable t) {
        // return a safe default
        return List.of(new Course("C0", "DefaultCourse"));
    }
}


Controller StudentController.java
package com.example.cb.controller;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.service.StudentService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StudentController {
    private final StudentService svc;

    public StudentController(StudentService svc){ this.svc = svc; }

    @GetMapping("/students/{id}")
    public Student getStudent(@PathVariable String id){
        return svc.getStudent(id);
    }

    @GetMapping("/courses")
    public List<Course> getCourses(){
        return svc.getCourses();
    }
}

•	API GateWay Pattern:
pom.xml (important parts)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webflux</artifactId>
  </dependency>

  <dependency>
    <groupId>org.springframework.cloud</groupId>
    <artifactId>spring-cloud-starter-gateway</artifactId>
  </dependency>
</dependencies>

<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.cloud</groupId>
      <artifactId>spring-cloud-dependencies</artifactId>
      <version>2023.0.1</version> <!-- match your Spring Boot version -->
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
GatewayServiceApplication.java
package com.example.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class GatewayServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(GatewayServiceApplication.class, args);
    }

6) Student Service (port 8081)
pom.xml (basic)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
  </dependency>
</dependencies>
________________________________________
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
________________________________________
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
________________________________________
StudentController.java
package com.example.student.controller;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {
    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        return Map.of(
            "id", id,
            "name", id.equals("1") ? "Alice" : "Bob",
            "marks", 85
        );
    }
}
7) Course Service (port 8082)
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
________________________________________
CourseController.java
package com.example.course.controller;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics")
        );
    }
}

•	Chained Service Pattern:

application.yml
server:
  port: 8082
spring:
  application:
    name: course-service
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
CourseController.java
package com.example.course.controller;

import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics"),
            Map.of("id", "C3", "title", "Chemistry")
        );
    }
}
✅ Returns a static list of courses.
________________________________________
🚀 Service 2: Student Service (port 8081)
This service returns student info + marks and also calls the Course Service (chaining).
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
StudentController.java
package com.example.student.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;
import java.util.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        // Static student data
        Map<String, Object> student = Map.of(
                "id", id,
                "name", id.equals("1") ? "Alice" : "Bob",
                "marks", Map.of("C1", 85, "C2", 75, "C3", 90)
        );

        // Chained call → Course Service (http://localhost:8082)
        List<?> courses = restTemplate.getForObject("http://localhost:8082/api/courses", List.class);

        return Map.of(
                "student", student,
                "courses", courses
        );
    }
}
✅ Here’s our first chain:
Student Service → calls → Course Service internally.
________________________________________
🚀 Service 3: Summary Service (port 8080)
This is the entry point (client calls only this).
It will call the Student Service, which in turn calls Course Service.
application.yml
server:
  port: 8080
spring:
  application:
    name: summary-service
SummaryServiceApplication.java
package com.example.summary;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SummaryServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(SummaryServiceApplication.class, args);
    }
}
SummaryController.java
package com.example.summary.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

@RestController
@RequestMapping("/api/summary")
public class SummaryController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getSummary(@PathVariable String id) {
        // Chained call → Student Service
        Map<?, ?> studentData = restTemplate.getForObject("http://localhost:8081/api/students/" + id, Map.class);

        // Calculate average marks
        Map<?, ?> student = (Map<?, ?>) studentData.get("student");
        Map<String, Integer> marks = (Map<String, Integer>) student.get("marks");
        double avg = marks.values().stream().mapToInt(Integer::intValue).average().orElse(0);

        return Map.of(
                "studentName", student.get("name"),
                "averageMarks", avg,
                "courses", studentData.get("courses")
        );
    }
}
•	Aggrgator Pattern:
•	A) student-service
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    @GetMapping("/student")
•	    public Map<String, Object> getStudent() {
•	        Map<String, Object> student = new HashMap<>();
•	        student.put("id", 1);
•	        student.put("name", "Aryaman");
•	        student.put("age", 22);
•	        return student;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=student-service
•	________________________________________
•	🧩 (B) course-service
•	CourseController.java
•	package com.example.courseservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class CourseController {
•	
•	    @GetMapping("/courses")
•	    public List<String> getCourses() {
•	        return Arrays.asList("Cloud Computing", "Microservices", "Data Structures");
•	    }
•	}
•	application.properties
•	server.port=8082
•	spring.application.name=course-service
•	________________________________________
•	🧩 (C) aggregator-service
•	This is where aggregation happens.
•	AggregatorController.java
•	package com.example.aggregatorservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	import java.util.*;
•	
•	@RestController
•	public class AggregatorController {
•	
•	    RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentDetails")
•	    public Map<String, Object> getStudentDetails() {
•	        // Call student service
•	        Map<String, Object> student =
•	                restTemplate.getForObject("http://localhost:8081/student", Map.class);
•	
•	        // Call course service
•	        List<String> courses =
•	                restTemplate.getForObject("http://localhost:8082/courses", List.class);
•	
•	        // Aggregate data
•	        Map<String, Object> response = new HashMap<>();
•	        response.put("student", student);
•	        response.put("courses", courses);
•	
•	        return response;
•	    }
•	}

•	Rate Limiting Pattern:

CourseController.java
package com.example.courseservice.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.*;

@RestController
public class CourseController {

    @GetMapping("/courses/all")
    public List<String> getCourses() {
        return Arrays.asList("Cloud Computing", "Microservices", "Spring Boot", "Java");
    }
}
________________________________________
🧩 Step 3: Add Rate Limiting Logic (Interceptor or Filter)
Here, we’ll use a simple in-memory HashMap to track requests per IP.
RateLimitingInterceptor.java
package com.example.courseservice.config;

import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitingInterceptor implements HandlerInterceptor {

    private static final int LIMIT = 5; // max requests
    private static final long TIME_WINDOW = 60_000; // 1 minute in ms

    private Map<String, List<Long>> requestLog = new ConcurrentHashMap<>();

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String clientIp = request.getRemoteAddr();

        long now = System.currentTimeMillis();
        requestLog.putIfAbsent(clientIp, new ArrayList<>());

        // remove old requests outside window
        requestLog.get(clientIp).removeIf(time -> time + TIME_WINDOW < now);

        if (requestLog.get(clientIp).size() >= LIMIT) {
            response.setStatus(429); // Too Many Requests
            response.getWriter().write("Rate limit exceeded. Try again later.");
            return false;
        }

        requestLog.get(clientIp).add(now);
        return true;
    }
}
________________________________________
🧩 Step 4: Register the Interceptor
WebConfig.java
package com.example.courseservice.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Autowired
    private RateLimitingInterceptor rateLimitingInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(rateLimitingInterceptor);
    }
}

•	Retry Pattern:
•	(A) marks-service
•	MarksController.java
•	package com.example.marksservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class MarksController {
•	
•	    @GetMapping("/marks")
•	    public Map<String, Object> getMarks() {
•	        // simulate random failure
•	        if (new Random().nextInt(3) == 0) {
•	            throw new RuntimeException("Temporary Marks Service Error!");
•	        }
•	
•	        Map<String, Object> marks = new HashMap<>();
•	        marks.put("math", 85);
•	        marks.put("science", 90);
•	        marks.put("english", 88);
•	        return marks;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=marks-service
•	________________________________________
•	🧩 (B) student-service
•	Add dependency in pom.xml
•	Add this inside <dependencies>:
•	<dependency>
•	    <groupId>io.github.resilience4j</groupId>
•	    <artifactId>resilience4j-spring-boot3</artifactId>
•	</dependency>
•	________________________________________
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import io.github.resilience4j.retry.annotation.Retry;
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    private final RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentMarks")
•	    @Retry(name = "marksService", fallbackMethod = "fallbackMarks")
•	    public Map<String, Object> getStudentMarks() {
•	        return restTemplate.getForObject("http://localhost:8081/marks", Map.class);
•	    }
•	
•	    // fallback when retries fail
•	    public Map<String, Object> fallbackMarks(Exception e) {
•	        Map<String, Object> fallback = new HashMap<>();
•	        fallback.put("message", "Marks Service not available right now. Please try later.");
•	        return fallback;
•	    }
•	}
•	________________________________________
•	application.properties
•	server.port=8082
•	spring.application.name=student-service
•	
•	# Retry Configuration
•	resilience4j.retry.instances.marksService.max-attempts=3
•	resilience4j.retry.instances.marksService.wait-duration=2s

•	Circuit breaker:
5) pom.xml (essential bits)
Use the generated pom and ensure dependencies for resilience4j. Minimal pom content (only dependency parts shown):
<!-- include inside <dependencies> in your generated pom.xml -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
</dependency>

<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>

<!-- Resilience4j spring-boot starter -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-spring-boot3</artifactId> <!-- or -spring-boot2 depending on Boot -->
  <version>2.0.0</version> <!-- pick a version compatible with your Spring Boot -->
</dependency>

<!-- Optional: if using annotations -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-circuitbreaker</artifactId>
</dependency>

7) Main app: CbDemoApplication.java
package com.example.cb;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CbDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(CbDemoApplication.class, args);
    }
}
Simple Spring Boot entry point.
ExternalCourseService.java
package com.example.cb.service;

import com.example.cb.model.Course;
import java.time.Duration;
import java.util.List;
import java.util.Random;
import org.springframework.stereotype.Service;

@Service
public class ExternalCourseService {

    private final Random rnd = new Random();

    // Simulate a downstream call that fails randomly
    public List<Course> getCoursesFromRemote() {
        int r = rnd.nextInt(10);
        // Simulate slowness
        if (r < 3) {
            // 30% chance: throw exception (simulate failure)
            throw new RuntimeException("Downstream service error");
        } else if (r < 6) {
            // 30% chance: slow response (simulate timeout scenario)
            try { Thread.sleep(3000); } catch (InterruptedException ignored) {}
        }
        // otherwise success
        return List.of(new Course("C1","Math"), new Course("C2","Physics"));
    }
}
StudentService.java — where Circuit Breaker is used
package com.example.cb.service;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.repository.InMemoryStudentRepo;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class StudentService {
    private final InMemoryStudentRepo repo;
    private final ExternalCourseService extService;

    public StudentService(InMemoryStudentRepo repo, ExternalCourseService extService){
        this.repo = repo;
        this.extService = extService;
    }

    // Regular repository call:
    public Student getStudent(String id) {
        return repo.findById(id).orElse(null);
    }

    // This method calls an unstable downstream; attach a Circuit Breaker.
    // name = "externalCourseService" must match application.yml instance name.
    @CircuitBreaker(name = "externalCourseService", fallbackMethod = "coursesFallback")
    public List<Course> getCourses() {
        return extService.getCoursesFromRemote();
    }

    // Fallback signature must match original method's return type and accept the same args plus Throwable
    public List<Course> coursesFallback(Throwable t) {
        // return a safe default
        return List.of(new Course("C0", "DefaultCourse"));
    }
}


Controller StudentController.java
package com.example.cb.controller;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.service.StudentService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StudentController {
    private final StudentService svc;

    public StudentController(StudentService svc){ this.svc = svc; }

    @GetMapping("/students/{id}")
    public Student getStudent(@PathVariable String id){
        return svc.getStudent(id);
    }

    @GetMapping("/courses")
    public List<Course> getCourses(){
        return svc.getCourses();
    }
}

•	API GateWay Pattern:
pom.xml (important parts)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webflux</artifactId>
  </dependency>

  <dependency>
    <groupId>org.springframework.cloud</groupId>
    <artifactId>spring-cloud-starter-gateway</artifactId>
  </dependency>
</dependencies>

<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.cloud</groupId>
      <artifactId>spring-cloud-dependencies</artifactId>
      <version>2023.0.1</version> <!-- match your Spring Boot version -->
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
GatewayServiceApplication.java
package com.example.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class GatewayServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(GatewayServiceApplication.class, args);
    }

6) Student Service (port 8081)
pom.xml (basic)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
  </dependency>
</dependencies>
________________________________________
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
________________________________________
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
________________________________________
StudentController.java
package com.example.student.controller;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {
    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        return Map.of(
            "id", id,
            "name", id.equals("1") ? "Alice" : "Bob",
            "marks", 85
        );
    }
}
7) Course Service (port 8082)
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
________________________________________
CourseController.java
package com.example.course.controller;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics")
        );
    }
}

•	Chained Service Pattern:

application.yml
server:
  port: 8082
spring:
  application:
    name: course-service
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
CourseController.java
package com.example.course.controller;

import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics"),
            Map.of("id", "C3", "title", "Chemistry")
        );
    }
}
✅ Returns a static list of courses.
________________________________________
🚀 Service 2: Student Service (port 8081)
This service returns student info + marks and also calls the Course Service (chaining).
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
StudentController.java
package com.example.student.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;
import java.util.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        // Static student data
        Map<String, Object> student = Map.of(
                "id", id,
                "name", id.equals("1") ? "Alice" : "Bob",
                "marks", Map.of("C1", 85, "C2", 75, "C3", 90)
        );

        // Chained call → Course Service (http://localhost:8082)
        List<?> courses = restTemplate.getForObject("http://localhost:8082/api/courses", List.class);

        return Map.of(
                "student", student,
                "courses", courses
        );
    }
}
✅ Here’s our first chain:
Student Service → calls → Course Service internally.
________________________________________
🚀 Service 3: Summary Service (port 8080)
This is the entry point (client calls only this).
It will call the Student Service, which in turn calls Course Service.
application.yml
server:
  port: 8080
spring:
  application:
    name: summary-service
SummaryServiceApplication.java
package com.example.summary;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SummaryServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(SummaryServiceApplication.class, args);
    }
}
SummaryController.java
package com.example.summary.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

@RestController
@RequestMapping("/api/summary")
public class SummaryController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getSummary(@PathVariable String id) {
        // Chained call → Student Service
        Map<?, ?> studentData = restTemplate.getForObject("http://localhost:8081/api/students/" + id, Map.class);

        // Calculate average marks
        Map<?, ?> student = (Map<?, ?>) studentData.get("student");
        Map<String, Integer> marks = (Map<String, Integer>) student.get("marks");
        double avg = marks.values().stream().mapToInt(Integer::intValue).average().orElse(0);

        return Map.of(
                "studentName", student.get("name"),
                "averageMarks", avg,
                "courses", studentData.get("courses")
        );
    }
}
•	Aggrgator Pattern:
•	A) student-service
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    @GetMapping("/student")
•	    public Map<String, Object> getStudent() {
•	        Map<String, Object> student = new HashMap<>();
•	        student.put("id", 1);
•	        student.put("name", "Aryaman");
•	        student.put("age", 22);
•	        return student;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=student-service
•	________________________________________
•	🧩 (B) course-service
•	CourseController.java
•	package com.example.courseservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class CourseController {
•	
•	    @GetMapping("/courses")
•	    public List<String> getCourses() {
•	        return Arrays.asList("Cloud Computing", "Microservices", "Data Structures");
•	    }
•	}
•	application.properties
•	server.port=8082
•	spring.application.name=course-service
•	________________________________________
•	🧩 (C) aggregator-service
•	This is where aggregation happens.
•	AggregatorController.java
•	package com.example.aggregatorservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	import java.util.*;
•	
•	@RestController
•	public class AggregatorController {
•	
•	    RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentDetails")
•	    public Map<String, Object> getStudentDetails() {
•	        // Call student service
•	        Map<String, Object> student =
•	                restTemplate.getForObject("http://localhost:8081/student", Map.class);
•	
•	        // Call course service
•	        List<String> courses =
•	                restTemplate.getForObject("http://localhost:8082/courses", List.class);
•	
•	        // Aggregate data
•	        Map<String, Object> response = new HashMap<>();
•	        response.put("student", student);
•	        response.put("courses", courses);
•	
•	        return response;
•	    }
•	}

•	Rate Limiting Pattern:

CourseController.java
package com.example.courseservice.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.*;

@RestController
public class CourseController {

    @GetMapping("/courses/all")
    public List<String> getCourses() {
        return Arrays.asList("Cloud Computing", "Microservices", "Spring Boot", "Java");
    }
}
________________________________________
🧩 Step 3: Add Rate Limiting Logic (Interceptor or Filter)
Here, we’ll use a simple in-memory HashMap to track requests per IP.
RateLimitingInterceptor.java
package com.example.courseservice.config;

import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitingInterceptor implements HandlerInterceptor {

    private static final int LIMIT = 5; // max requests
    private static final long TIME_WINDOW = 60_000; // 1 minute in ms

    private Map<String, List<Long>> requestLog = new ConcurrentHashMap<>();

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String clientIp = request.getRemoteAddr();

        long now = System.currentTimeMillis();
        requestLog.putIfAbsent(clientIp, new ArrayList<>());

        // remove old requests outside window
        requestLog.get(clientIp).removeIf(time -> time + TIME_WINDOW < now);

        if (requestLog.get(clientIp).size() >= LIMIT) {
            response.setStatus(429); // Too Many Requests
            response.getWriter().write("Rate limit exceeded. Try again later.");
            return false;
        }

        requestLog.get(clientIp).add(now);
        return true;
    }
}
________________________________________
🧩 Step 4: Register the Interceptor
WebConfig.java
package com.example.courseservice.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Autowired
    private RateLimitingInterceptor rateLimitingInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(rateLimitingInterceptor);
    }
}

•	Retry Pattern:
•	(A) marks-service
•	MarksController.java
•	package com.example.marksservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class MarksController {
•	
•	    @GetMapping("/marks")
•	    public Map<String, Object> getMarks() {
•	        // simulate random failure
•	        if (new Random().nextInt(3) == 0) {
•	            throw new RuntimeException("Temporary Marks Service Error!");
•	        }
•	
•	        Map<String, Object> marks = new HashMap<>();
•	        marks.put("math", 85);
•	        marks.put("science", 90);
•	        marks.put("english", 88);
•	        return marks;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=marks-service
•	________________________________________
•	🧩 (B) student-service
•	Add dependency in pom.xml
•	Add this inside <dependencies>:
•	<dependency>
•	    <groupId>io.github.resilience4j</groupId>
•	    <artifactId>resilience4j-spring-boot3</artifactId>
•	</dependency>
•	________________________________________
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import io.github.resilience4j.retry.annotation.Retry;
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    private final RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentMarks")
•	    @Retry(name = "marksService", fallbackMethod = "fallbackMarks")
•	    public Map<String, Object> getStudentMarks() {
•	        return restTemplate.getForObject("http://localhost:8081/marks", Map.class);
•	    }
•	
•	    // fallback when retries fail
•	    public Map<String, Object> fallbackMarks(Exception e) {
•	        Map<String, Object> fallback = new HashMap<>();
•	        fallback.put("message", "Marks Service not available right now. Please try later.");
•	        return fallback;
•	    }
•	}
•	________________________________________
•	application.properties
•	server.port=8082
•	spring.application.name=student-service
•	
•	# Retry Configuration
•	resilience4j.retry.instances.marksService.max-attempts=3
•	resilience4j.retry.instances.marksService.wait-duration=2s

•	Circuit breaker:
5) pom.xml (essential bits)
Use the generated pom and ensure dependencies for resilience4j. Minimal pom content (only dependency parts shown):
<!-- include inside <dependencies> in your generated pom.xml -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
</dependency>

<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>

<!-- Resilience4j spring-boot starter -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-spring-boot3</artifactId> <!-- or -spring-boot2 depending on Boot -->
  <version>2.0.0</version> <!-- pick a version compatible with your Spring Boot -->
</dependency>

<!-- Optional: if using annotations -->
<dependency>
  <groupId>io.github.resilience4j</groupId>
  <artifactId>resilience4j-circuitbreaker</artifactId>
</dependency>

7) Main app: CbDemoApplication.java
package com.example.cb;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CbDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(CbDemoApplication.class, args);
    }
}
Simple Spring Boot entry point.
ExternalCourseService.java
package com.example.cb.service;

import com.example.cb.model.Course;
import java.time.Duration;
import java.util.List;
import java.util.Random;
import org.springframework.stereotype.Service;

@Service
public class ExternalCourseService {

    private final Random rnd = new Random();

    // Simulate a downstream call that fails randomly
    public List<Course> getCoursesFromRemote() {
        int r = rnd.nextInt(10);
        // Simulate slowness
        if (r < 3) {
            // 30% chance: throw exception (simulate failure)
            throw new RuntimeException("Downstream service error");
        } else if (r < 6) {
            // 30% chance: slow response (simulate timeout scenario)
            try { Thread.sleep(3000); } catch (InterruptedException ignored) {}
        }
        // otherwise success
        return List.of(new Course("C1","Math"), new Course("C2","Physics"));
    }
}
StudentService.java — where Circuit Breaker is used
package com.example.cb.service;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.repository.InMemoryStudentRepo;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class StudentService {
    private final InMemoryStudentRepo repo;
    private final ExternalCourseService extService;

    public StudentService(InMemoryStudentRepo repo, ExternalCourseService extService){
        this.repo = repo;
        this.extService = extService;
    }

    // Regular repository call:
    public Student getStudent(String id) {
        return repo.findById(id).orElse(null);
    }

    // This method calls an unstable downstream; attach a Circuit Breaker.
    // name = "externalCourseService" must match application.yml instance name.
    @CircuitBreaker(name = "externalCourseService", fallbackMethod = "coursesFallback")
    public List<Course> getCourses() {
        return extService.getCoursesFromRemote();
    }

    // Fallback signature must match original method's return type and accept the same args plus Throwable
    public List<Course> coursesFallback(Throwable t) {
        // return a safe default
        return List.of(new Course("C0", "DefaultCourse"));
    }
}


Controller StudentController.java
package com.example.cb.controller;

import com.example.cb.model.Course;
import com.example.cb.model.Student;
import com.example.cb.service.StudentService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StudentController {
    private final StudentService svc;

    public StudentController(StudentService svc){ this.svc = svc; }

    @GetMapping("/students/{id}")
    public Student getStudent(@PathVariable String id){
        return svc.getStudent(id);
    }

    @GetMapping("/courses")
    public List<Course> getCourses(){
        return svc.getCourses();
    }
}

•	API GateWay Pattern:
pom.xml (important parts)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webflux</artifactId>
  </dependency>

  <dependency>
    <groupId>org.springframework.cloud</groupId>
    <artifactId>spring-cloud-starter-gateway</artifactId>
  </dependency>
</dependencies>

<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.cloud</groupId>
      <artifactId>spring-cloud-dependencies</artifactId>
      <version>2023.0.1</version> <!-- match your Spring Boot version -->
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
GatewayServiceApplication.java
package com.example.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class GatewayServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(GatewayServiceApplication.class, args);
    }

6) Student Service (port 8081)
pom.xml (basic)
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
  </dependency>
</dependencies>
________________________________________
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
________________________________________
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
________________________________________
StudentController.java
package com.example.student.controller;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {
    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        return Map.of(
            "id", id,
            "name", id.equals("1") ? "Alice" : "Bob",
            "marks", 85
        );
    }
}
7) Course Service (port 8082)
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
________________________________________
CourseController.java
package com.example.course.controller;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics")
        );
    }
}

•	Chained Service Pattern:

application.yml
server:
  port: 8082
spring:
  application:
    name: course-service
CourseServiceApplication.java
package com.example.course;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CourseServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(CourseServiceApplication.class, args);
    }
}
CourseController.java
package com.example.course.controller;

import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/courses")
public class CourseController {
    @GetMapping
    public List<Map<String, Object>> getCourses() {
        return List.of(
            Map.of("id", "C1", "title", "Math"),
            Map.of("id", "C2", "title", "Physics"),
            Map.of("id", "C3", "title", "Chemistry")
        );
    }
}
✅ Returns a static list of courses.
________________________________________
🚀 Service 2: Student Service (port 8081)
This service returns student info + marks and also calls the Course Service (chaining).
application.yml
server:
  port: 8081
spring:
  application:
    name: student-service
StudentServiceApplication.java
package com.example.student;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StudentServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(StudentServiceApplication.class, args);
    }
}
StudentController.java
package com.example.student.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;
import java.util.*;

@RestController
@RequestMapping("/api/students")
public class StudentController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getStudent(@PathVariable String id) {
        // Static student data
        Map<String, Object> student = Map.of(
                "id", id,
                "name", id.equals("1") ? "Alice" : "Bob",
                "marks", Map.of("C1", 85, "C2", 75, "C3", 90)
        );

        // Chained call → Course Service (http://localhost:8082)
        List<?> courses = restTemplate.getForObject("http://localhost:8082/api/courses", List.class);

        return Map.of(
                "student", student,
                "courses", courses
        );
    }
}
✅ Here’s our first chain:
Student Service → calls → Course Service internally.
________________________________________
🚀 Service 3: Summary Service (port 8080)
This is the entry point (client calls only this).
It will call the Student Service, which in turn calls Course Service.
application.yml
server:
  port: 8080
spring:
  application:
    name: summary-service
SummaryServiceApplication.java
package com.example.summary;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SummaryServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(SummaryServiceApplication.class, args);
    }
}
SummaryController.java
package com.example.summary.controller;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

@RestController
@RequestMapping("/api/summary")
public class SummaryController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/{id}")
    public Map<String, Object> getSummary(@PathVariable String id) {
        // Chained call → Student Service
        Map<?, ?> studentData = restTemplate.getForObject("http://localhost:8081/api/students/" + id, Map.class);

        // Calculate average marks
        Map<?, ?> student = (Map<?, ?>) studentData.get("student");
        Map<String, Integer> marks = (Map<String, Integer>) student.get("marks");
        double avg = marks.values().stream().mapToInt(Integer::intValue).average().orElse(0);

        return Map.of(
                "studentName", student.get("name"),
                "averageMarks", avg,
                "courses", studentData.get("courses")
        );
    }
}
•	Aggrgator Pattern:
•	A) student-service
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    @GetMapping("/student")
•	    public Map<String, Object> getStudent() {
•	        Map<String, Object> student = new HashMap<>();
•	        student.put("id", 1);
•	        student.put("name", "Aryaman");
•	        student.put("age", 22);
•	        return student;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=student-service
•	________________________________________
•	🧩 (B) course-service
•	CourseController.java
•	package com.example.courseservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class CourseController {
•	
•	    @GetMapping("/courses")
•	    public List<String> getCourses() {
•	        return Arrays.asList("Cloud Computing", "Microservices", "Data Structures");
•	    }
•	}
•	application.properties
•	server.port=8082
•	spring.application.name=course-service
•	________________________________________
•	🧩 (C) aggregator-service
•	This is where aggregation happens.
•	AggregatorController.java
•	package com.example.aggregatorservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	import java.util.*;
•	
•	@RestController
•	public class AggregatorController {
•	
•	    RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentDetails")
•	    public Map<String, Object> getStudentDetails() {
•	        // Call student service
•	        Map<String, Object> student =
•	                restTemplate.getForObject("http://localhost:8081/student", Map.class);
•	
•	        // Call course service
•	        List<String> courses =
•	                restTemplate.getForObject("http://localhost:8082/courses", List.class);
•	
•	        // Aggregate data
•	        Map<String, Object> response = new HashMap<>();
•	        response.put("student", student);
•	        response.put("courses", courses);
•	
•	        return response;
•	    }
•	}

•	Rate Limiting Pattern:

CourseController.java
package com.example.courseservice.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.*;

@RestController
public class CourseController {

    @GetMapping("/courses/all")
    public List<String> getCourses() {
        return Arrays.asList("Cloud Computing", "Microservices", "Spring Boot", "Java");
    }
}
________________________________________
🧩 Step 3: Add Rate Limiting Logic (Interceptor or Filter)
Here, we’ll use a simple in-memory HashMap to track requests per IP.
RateLimitingInterceptor.java
package com.example.courseservice.config;

import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitingInterceptor implements HandlerInterceptor {

    private static final int LIMIT = 5; // max requests
    private static final long TIME_WINDOW = 60_000; // 1 minute in ms

    private Map<String, List<Long>> requestLog = new ConcurrentHashMap<>();

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String clientIp = request.getRemoteAddr();

        long now = System.currentTimeMillis();
        requestLog.putIfAbsent(clientIp, new ArrayList<>());

        // remove old requests outside window
        requestLog.get(clientIp).removeIf(time -> time + TIME_WINDOW < now);

        if (requestLog.get(clientIp).size() >= LIMIT) {
            response.setStatus(429); // Too Many Requests
            response.getWriter().write("Rate limit exceeded. Try again later.");
            return false;
        }

        requestLog.get(clientIp).add(now);
        return true;
    }
}
________________________________________
🧩 Step 4: Register the Interceptor
WebConfig.java
package com.example.courseservice.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Autowired
    private RateLimitingInterceptor rateLimitingInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(rateLimitingInterceptor);
    }
}

•	Retry Pattern:
•	(A) marks-service
•	MarksController.java
•	package com.example.marksservice.controller;
•	
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import java.util.*;
•	
•	@RestController
•	public class MarksController {
•	
•	    @GetMapping("/marks")
•	    public Map<String, Object> getMarks() {
•	        // simulate random failure
•	        if (new Random().nextInt(3) == 0) {
•	            throw new RuntimeException("Temporary Marks Service Error!");
•	        }
•	
•	        Map<String, Object> marks = new HashMap<>();
•	        marks.put("math", 85);
•	        marks.put("science", 90);
•	        marks.put("english", 88);
•	        return marks;
•	    }
•	}
•	application.properties
•	server.port=8081
•	spring.application.name=marks-service
•	________________________________________
•	🧩 (B) student-service
•	Add dependency in pom.xml
•	Add this inside <dependencies>:
•	<dependency>
•	    <groupId>io.github.resilience4j</groupId>
•	    <artifactId>resilience4j-spring-boot3</artifactId>
•	</dependency>
•	________________________________________
•	StudentController.java
•	package com.example.studentservice.controller;
•	
•	import io.github.resilience4j.retry.annotation.Retry;
•	import org.springframework.web.bind.annotation.GetMapping;
•	import org.springframework.web.bind.annotation.RestController;
•	import org.springframework.web.client.RestTemplate;
•	
•	import java.util.*;
•	
•	@RestController
•	public class StudentController {
•	
•	    private final RestTemplate restTemplate = new RestTemplate();
•	
•	    @GetMapping("/studentMarks")
•	    @Retry(name = "marksService", fallbackMethod = "fallbackMarks")
•	    public Map<String, Object> getStudentMarks() {
•	        return restTemplate.getForObject("http://localhost:8081/marks", Map.class);
•	    }
•	
•	    // fallback when retries fail
•	    public Map<String, Object> fallbackMarks(Exception e) {
•	        Map<String, Object> fallback = new HashMap<>();
•	        fallback.put("message", "Marks Service not available right now. Please try later.");
•	        return fallback;
•	    }
•	}
•	________________________________________
•	application.properties
•	server.port=8082
•	spring.application.name=student-service
•	
•	# Retry Configuration
•	resilience4j.retry.instances.marksService.max-attempts=3
•	resilience4j.retry.instances.marksService.wait-duration=2s

