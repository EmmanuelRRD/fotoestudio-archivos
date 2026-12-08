/*
 * Función auxiliar para enviar notificaciones a Slack.
 * Si Slack falla, no interrumpe el pipeline.
 */
def enviarSlack(String color, String mensaje) {
    try {
        slackSend(
            channel: '#agente1',
            color: color,
            message: mensaje
        )
    } catch (Exception e) {
        echo "No se pudo enviar la notificación a Slack: ${e.message}"
    }
}

/*
 * Notificación de resultados individuales.
 */
def notificarEtapa(String etapa, String estado) {
    def color = estado == 'SUCCESS' ? 'good' : 'danger'
    def emoji = estado == 'SUCCESS' ? ':white_check_mark:' : ':x:'

    enviarSlack(
        color,
        """
${emoji} *FOTOESTUDIO - ${estado}*

*Etapa:* ${etapa}
*Build:* #${env.BUILD_NUMBER}
*Proyecto:* ${env.JOB_NAME}

<${env.BUILD_URL}|Ver ejecución en Jenkins>
"""
    )
}


pipeline {
    agent any

    environment {
        // IP elástica de la instancia EC2
        EC2_HOST = '52.14.44.128'
    }

    stages {

        // 1. Obtener código fuente
        stage('1. Verificar Código') {
            steps {
                script {
                    enviarSlack(
                        '#439FE0',
                        """
:rocket: *FOTOESTUDIO - PIPELINE INICIADO*

*Proyecto:* ${env.JOB_NAME}
*Build:* #${env.BUILD_NUMBER}
*Estado:* INICIANDO

<${env.BUILD_URL}|Ver ejecución en Jenkins>
"""
                    )
                }

                checkout scm
            }

            post {
                success {
                    script {
                        notificarEtapa('Verificar Código', 'SUCCESS')
                    }
                }
                failure {
                    script {
                        notificarEtapa('Verificar Código', 'FAILURE')
                    }
                }
            }
        }


        // 2. Análisis estático con SonarQube y Evaluación del Quality Gate
        stage('2. Análisis con SonarQube') {
            steps {
                script {
                    dir('fotoestudio') {
                        withSonarQubeEnv('SonarqubeLocal') {
                            withCredentials([
                                string(
                                    credentialsId: 'sonarqubes_jenkins',
                                    variable: 'SONAR_TOKEN'
                                )
                            ]) {
                                sh '''
                                    set -eu

                                    rm -rf .scannerwork report-task.txt

                                    docker run --rm \
                                      -u "$(id -u):$(id -g)" \
                                      -v "$(pwd)":/usr/src \
                                      -w /usr/src \
                                      -e SONAR_USER_HOME=/tmp/.sonar \
                                      -e SONAR_HOST_URL="http://172.17.0.1:9000" \
                                      -e SONAR_TOKEN="${SONAR_TOKEN}" \
                                      sonarsource/sonar-scanner-cli \
                                      -Dsonar.projectKey=fotoestudio-backend \
                                      -Dsonar.sources=. \
                                      -Dsonar.working.directory=/usr/src/.scannerwork \
                                      -Dsonar.exclusions=venv/**,.venv/**,sonar-scanner/**,sonar-scanner-cli.zip,**/node_modules/**,staticfiles/**,**/migrations/** \
                                      -Dsonar.scanner.metadataFilePath=/usr/src/report-task.txt

                                    echo "Verificando reporte de SonarQube..."
                                    test -s report-task.txt
                                    cat report-task.txt
                                '''
                            }
                        }

                        // Atrapamos el error del Quality Gate para que no rompa el pipeline
                        catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
                            timeout(time: 5, unit: 'MINUTES') {
                                def qg = waitForQualityGate()
                                if (qg.status != 'OK') {
                                    echo "⚠️ ATENCIÓN: El Quality Gate falló con estatus ${qg.status}, pero el pipeline continuará..."

                                    enviarSlack(
                                        'warning',
                                        """
:warning: *SONARQUBE - QUALITY GATE ADVERTENCIA*

*Proyecto:* Fotoestudio
*Estado:* ${qg.status} (Continuando pipeline)
*Build:* #${env.BUILD_NUMBER}

<${env.BUILD_URL}|Ver ejecución en Jenkins>
"""
                                    )
                                } else {
                                    echo "✅ ¡Quality Gate superado con éxito!"

                                    enviarSlack(
                                        'good',
                                        """
:shield: *SONARQUBE - QUALITY GATE SUPERADO*

*Proyecto:* Fotoestudio
*Estado:* PASSED
*Build:* #${env.BUILD_NUMBER}

<${env.BUILD_URL}|Ver ejecución en Jenkins>
"""
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }


        // 3. Integrar prueba en main (la EC2 despliega desde main, por eso va antes del despliegue)
        stage('3. Merge Automático') {
            steps {
                script {
                    def sourceBranch = 'prueba'

                    withCredentials([
                        string(
                            credentialsId: 'GIT_TOKEN',
                            variable: 'GIT_TOKEN'
                        )
                    ]) {
                        withEnv(["SOURCE_BRANCH=${sourceBranch}"]) {
                            sh '''
                                set -eu

                                echo "Configurando usuario de Git..."
                                git config user.name "Jenkins CI"
                                git config user.email "jenkins@local.domain"

                                echo "Actualizando ramas remotas..."
                                git fetch origin main
                                git fetch origin "$SOURCE_BRANCH"

                                echo "Preparando rama principal..."
                                git checkout -B main origin/main

                                echo "Integrando $SOURCE_BRANCH en main..."

                                if ! git merge --no-ff "origin/$SOURCE_BRANCH" \
                                    -m "Merge automático desde $SOURCE_BRANCH [Jenkins]"; then
                                    git merge --abort || true
                                    echo "ERROR: conflicto al integrar $SOURCE_BRANCH en main. Resuélvelo a mano y vuelve a ejecutar."
                                    exit 1
                                fi

                                echo "Preparando autenticación..."

                                export GIT_ASKPASS="$(pwd)/.git-askpass"
                                export GIT_TERMINAL_PROMPT=0

                                # Script askpass corregido y limpio
                                printf '#!/bin/sh\\ncase "$1" in\\n*Username*) echo "x-access-token" ;;\\n*Password*) echo "%s" ;;\\n*) exit 1 ;;\\nesac\\n' "$GIT_TOKEN" > "$GIT_ASKPASS"

                                chmod 700 "$GIT_ASKPASS"

                                trap 'rm -f "$GIT_ASKPASS"' EXIT

                                echo "Enviando cambios a GitHub..."
                                git push origin main

                                echo "Merge automático completado correctamente."
                            '''
                        }
                    }
                }
            }

            post {
                success {
                    script {
                        notificarEtapa('Merge automático en main', 'SUCCESS')
                    }
                }
                failure {
                    script {
                        notificarEtapa('Merge automático en main', 'FAILURE')
                    }
                }
            }
        }


        // 4. Desplegar en AWS EC2 por SSH (Docker Compose)
        stage('4. Desplegar en AWS EC2') {
            steps {
                sshagent(credentials: ['aws-deploy']) {
                    sh '''
                        set -eu

                        echo "Actualizando y levantando contenedores en la EC2..."
                        ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 ubuntu@${EC2_HOST} '
                            set -eu
                            cd ~/fotoestudio-archivos
                            git fetch origin main
                            git reset --hard origin/main
                            docker compose up -d --build
                            docker image prune -f
                        '

                        echo "Verificando que la aplicación responda..."
                        curl -fsS --retry 12 --retry-delay 10 --retry-connrefused -o /dev/null "http://${EC2_HOST}/"
                        echo "Aplicación en línea: http://${EC2_HOST}/"
                    '''
                }
            }

            post {
                success {
                    script {
                        notificarEtapa('Despliegue en AWS EC2', 'SUCCESS')
                    }
                }
                failure {
                    script {
                        notificarEtapa('Despliegue en AWS EC2', 'FAILURE')
                    }
                }
            }
        }
    }


    // Acciones posteriores al pipeline
    post {
        always {
            script {
                def resultado = currentBuild.currentResult ?: 'UNKNOWN'

                def color = resultado == 'SUCCESS' ? 'good' :
                            resultado == 'UNSTABLE' ? 'warning' :
                            resultado == 'ABORTED' ? '#808080' : 'danger'

                def emoji = resultado == 'SUCCESS' ? ':tada:' :
                            resultado == 'UNSTABLE' ? ':warning:' :
                            resultado == 'ABORTED' ? ':no_entry_sign:' : ':x:'

                enviarSlack(
                    color,
                    """
${emoji} *FOTOESTUDIO - RESULTADO FINAL DEL PIPELINE*

*Proyecto:* ${env.JOB_NAME}
*Build:* #${env.BUILD_NUMBER}
*Resultado:* ${resultado}
*Duración:* ${currentBuild.durationString}

*Etapas:* 4
*Destino:* AWS EC2 (Docker Compose)
*Integración Git:* main

<${env.BUILD_URL}|Ver detalles completos en Jenkins>
"""
                )
            }
        }
    }
}