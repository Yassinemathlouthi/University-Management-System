@echo off
echo ========================================
echo Starting All Microservices + Frontend
echo ========================================
echo.

echo Starting API Gateway (Port 5000)...
start "API Gateway" cmd /k "cd microservices\api-gateway && npm start"
timeout /t 2 /nobreak > nul

echo Starting Service Departements (Port 5001)...
start "Service Departements" cmd /k "cd microservices\service-departements && npm start"

echo Starting Service Specialites (Port 5002)...
start "Service Specialites" cmd /k "cd microservices\service-specialites && npm start"

echo Starting Service Matieres (Port 5003)...
start "Service Matieres" cmd /k "cd microservices\service-matieres && npm start"

echo Starting Service Groupes (Port 5004)...
start "Service Groupes" cmd /k "cd microservices\service-groupes && npm start"

echo Starting Service Salles (Port 5005)...
start "Service Salles" cmd /k "cd microservices\service-salles && npm start"

echo Starting Service Profil (Port 5006)...
start "Service Profil" cmd /k "cd microservices\service-profil && npm start"

echo Starting Service Roles (Port 5007)...
start "Service Roles" cmd /k "cd microservices\service-roles && npm start"

echo Starting Service Courses (Port 5008)...
start "Service Courses" cmd /k "cd microservices\service-courses && npm start"

echo Starting Service Grades (Port 5010)...
start "Service Grades" cmd /k "cd microservices\service-grades && npm start"

echo Starting Service Schedules (Port 5011)...
start "Service Schedules" cmd /k "cd microservices\service-schedules && npm start"

echo Starting Service Attendance (Port 5012)...
start "Service Attendance" cmd /k "cd microservices\service-attendance && npm start"

echo Starting Service Notifications (Port 5013)...
start "Service Notifications" cmd /k "cd microservices\service-notifications && npm start"

echo Starting Service Messaging (Port 5014)...
start "Service Messaging" cmd /k "cd microservices\service-messaging && npm start"

echo Starting Service Admissions (Port 5015)...
start "Service Admissions" cmd /k "cd microservices\service-admissions && npm start"

echo Starting Service Dept Analytics (Port 5016)...
start "Service Dept Analytics" cmd /k "cd microservices\service-dept-analytics && npm start"

echo Starting Service Students (Port 5017)...
start "Service Students" cmd /k "cd microservices\service-students && npm start"

echo Starting Service PFE (Port 5018)...
start "Service PFE" cmd /k "cd microservices\service-pfe && npm start"

echo Starting Service Specialty Requests (Port 5019)...
start "Service Specialty Requests" cmd /k "cd microservices\service-specialty-requests && npm start"

echo Starting Service Specialty Selection (Port 5020)...
start "Service Specialty Selection" cmd /k "cd microservices\service-specialty-selection && npm start"

echo Starting Service Exams (Port 5021)...
start "Service Exams" cmd /k "cd microservices\service-exams && npm start"

timeout /t 3 /nobreak > nul

echo Starting Frontend (Port 5173)...
start "Frontend React" cmd /k "cd frontend && npm run dev"

echo.
echo ========================================
echo All services started!
echo ========================================
echo.
echo Services:
echo   - API Gateway:     http://localhost:5000
echo   - Departements:    http://localhost:5001
echo   - Specialites:     http://localhost:5002
echo   - Matieres:        http://localhost:5003
echo   - Groupes:         http://localhost:5004
echo   - Salles:          http://localhost:5005
echo   - Profil:          http://localhost:5006
echo   - Roles:           http://localhost:5007
echo   - Courses:         http://localhost:5008
echo   - Grades:          http://localhost:5010
echo   - Schedules:       http://localhost:5011
echo   - Attendance:      http://localhost:5012
echo   - Notifications:   http://localhost:5013
echo   - Messaging:       http://localhost:5014
echo   - Admissions:      http://localhost:5015
echo   - Dept Analytics:  http://localhost:5016
echo   - Students:        http://localhost:5017  [Phase 2 - Academic Profiles]
echo   - PFE:             http://localhost:5018  [Phase 4 - PFE Management]
echo   - Specialty Req:   http://localhost:5019  [Specialty Selection System]
echo   - Specialty Sel:   http://localhost:5020  [NEW - Specialty Selection with Auto-Assignment]
echo   - Exams:           http://localhost:5021  [Exam Scheduling and Management]
echo   - Frontend:        http://localhost:5173
echo.
echo Wait 10 seconds for all services to be ready...
echo Then open: http://localhost:5173
echo.
pause

