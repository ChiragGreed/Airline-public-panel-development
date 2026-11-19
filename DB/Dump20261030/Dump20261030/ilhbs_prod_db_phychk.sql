-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `phychk`
--

DROP TABLE IF EXISTS `phychk`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `phychk` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `logdte` date NOT NULL,
  `flgtno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Flight number',
  `stdetd` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bagtag` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `paxnme` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bagtim` timestamp NULL DEFAULT NULL COMMENT 'Bag landed at',
  `infrmd` timestamp NULL DEFAULT NULL COMMENT 'Informed at',
  `reprtd` timestamp NULL DEFAULT NULL COMMENT 'Reported at',
  `clered` timestamp NULL DEFAULT NULL COMMENT 'Cleared at',
  `dgitem` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Item found',
  `usrlcn` bigint unsigned NOT NULL,
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `status` tinyint NOT NULL DEFAULT '0',
  `forusr` bigint unsigned NOT NULL,
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `phychk_cretby_foreign` (`cretby`),
  KEY `phychk_mdfyby_foreign` (`mdfyby`),
  KEY `phychk_forusr_foreign` (`forusr`),
  KEY `phychk_usrlcn_foreign` (`usrlcn`),
  CONSTRAINT `phychk_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `phychk_forusr_foreign` FOREIGN KEY (`forusr`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `phychk_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `phychk_usrlcn_foreign` FOREIGN KEY (`usrlcn`) REFERENCES `lcntab` (`uniqid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:47
